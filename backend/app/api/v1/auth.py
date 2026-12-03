"""
Authentication endpoints: register, login, and two-factor authentication (2FA).
"""
from fastapi import APIRouter, HTTPException, Depends, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.dependencies import get_db
from app.models.database import User, TwoFactorAuth
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    validate_password_complexity,
    get_current_user_id,
    generate_totp_secret,
    get_totp_provisioning_uri,
    verify_totp_code,
    generate_backup_codes,
    hash_backup_code,
    verify_backup_code,
    create_temp_token,
    decode_temp_token,
)

router = APIRouter(prefix="/auth", tags=["Auth"])


# ---------------------------------------------------------------------------
# Request / Response schemas
# ---------------------------------------------------------------------------

class RegisterRequest(BaseModel):
    first_name: str | None = None
    middle_name: str | None = None
    last_name: str | None = None
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    requires_2fa: bool = False
    access_token: str | None = None
    token_type: str = "bearer"
    temp_token: str | None = None
    user_id: str | None = None
    email: str | None = None


class TwoFactorSetupResponse(BaseModel):
    secret: str
    provisioning_uri: str


class TwoFactorEnableRequest(BaseModel):
    code: str  # 6-digit TOTP code to prove the authenticator works


class TwoFactorDisableRequest(BaseModel):
    password: str  # confirm password to disable 2FA


class TwoFactorVerifyRequest(BaseModel):
    temp_token: str
    code: str  # 6-digit TOTP code or backup code


class TwoFactorStatusResponse(BaseModel):
    is_enabled: bool


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

ALLOWED_DOMAINS = {"gmail.com", "gla.ac.in", "yahoo.com", "outlook.com", "hotmail.com"}


def normalize_email(email: str) -> str:
    return email.strip().lower()


def get_user_tfa(db: Session, user_id: str) -> TwoFactorAuth | None:
    return db.query(TwoFactorAuth).filter(TwoFactorAuth.user_id == user_id).first()


def _issue_full_token(user_id: str) -> dict:
    """Issue a standard 24-hour access token."""
    token = create_access_token(user_id)
    return {
        "requires_2fa": False,
        "access_token": token,
        "token_type": "bearer",
    }


# ---------------------------------------------------------------------------
# Register
# ---------------------------------------------------------------------------

@router.post("/register", status_code=201)
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    """Create a new user account."""
    email = normalize_email(req.email)
    domain = email.split("@")[-1]
    if domain not in ALLOWED_DOMAINS:
        raise HTTPException(
            status_code=422,
            detail=f"Email domain '@{domain}' is not allowed. Please use a supported provider.",
        )

    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="Email already registered.")

    is_valid, errors = validate_password_complexity(req.password)
    if not is_valid:
        raise HTTPException(
            status_code=422,
            detail=f"Password does not meet required conditions: {', '.join(errors)}.",
        )

    user = User(
        first_name=req.first_name.strip() if req.first_name else None,
        middle_name=req.middle_name.strip() if req.middle_name else None,
        last_name=req.last_name.strip() if req.last_name else None,
        email=email,
        password_hash=hash_password(req.password, enforce_rules=True),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Email already registered.")
    db.refresh(user)
    return {"id": user.id, "email": user.email, "created_at": user.created_at}


# ---------------------------------------------------------------------------
# Login (step 1: password)
# ---------------------------------------------------------------------------

@router.post("/login", response_model=TokenResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    """Exchange credentials for a JWT access token.

    If the user has 2FA enabled, a short-lived temp token is issued instead
    and the client must complete the /auth/2fa/verify step.
    """
    email = normalize_email(req.email)
    user = db.query(User).filter(func.lower(User.email) == email).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    tfa = get_user_tfa(db, user.id)
    if tfa and tfa.is_enabled:
        temp_token = create_temp_token(user_id=user.id)
        return {
            "requires_2fa": True,
            "access_token": None,
            "temp_token": temp_token,
            "user_id": user.id,
            "email": user.email,
        }

    return _issue_full_token(user.id)


# ---------------------------------------------------------------------------
# Login (step 2: 2FA verification)
# ---------------------------------------------------------------------------

@router.post("/2fa/verify", response_model=TokenResponse)
def verify_two_factor(req: TwoFactorVerifyRequest, db: Session = Depends(get_db)):
    """Verify a TOTP/backup code using a temp token and issue a full access token."""
    user_id = decode_temp_token(req.temp_token)
    if user_id is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired temporary token. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    tfa = get_user_tfa(db, user.id)
    if not tfa or not tfa.is_enabled:
        raise HTTPException(status_code=400, detail="Two-factor authentication is not enabled for this account.")

    code = req.code.strip()

    # Try TOTP code first
    if verify_totp_code(tfa.secret, code):
        return _issue_full_token(user.id)

    # Try backup codes (one-time use)
    if tfa.backup_codes:
        for backup in tfa.backup_codes:
            if not backup.get("used") and verify_backup_code(code, backup.get("code", "")):
                backup["used"] = True
                db.add(tfa)
                db.commit()
                return _issue_full_token(user.id)

    raise HTTPException(
        status_code=401,
        detail="Invalid two-factor authentication code.",
        headers={"WWW-Authenticate": "Bearer"},
    )


# ---------------------------------------------------------------------------
# 2FA management (require a valid access token)
# ---------------------------------------------------------------------------

@router.get("/2fa/status", response_model=TwoFactorStatusResponse)
def two_factor_status(current_user_id: str = Depends(get_current_user_id), db: Session = Depends(get_db)):
    """Return whether 2FA is enabled for the current user."""
    tfa = get_user_tfa(db, current_user_id)
    return {"is_enabled": bool(tfa and tfa.is_enabled)}


@router.post("/2fa/setup", response_model=TwoFactorSetupResponse)
def two_factor_setup(current_user_id: str = Depends(get_current_user_id), db: Session = Depends(get_db)):
    """Generate a TOTP secret and provisioning URI (QR code) for the user.

    The secret is stored but 2FA is NOT enabled until /auth/2fa/enable is called
    with a valid verification code.
    """
    tfa = get_user_tfa(db, current_user_id)
    user = db.query(User).filter(User.id == current_user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    if tfa and tfa.is_enabled:
        raise HTTPException(status_code=409, detail="Two-factor authentication is already enabled.")

    secret = generate_totp_secret()
    provisioning_uri = get_totp_provisioning_uri(secret, user.email)

    if tfa:
        # Update existing disabled record
        tfa.secret = secret
        tfa.is_enabled = False
        tfa.backup_codes = None
    else:
        tfa = TwoFactorAuth(user_id=current_user_id, secret=secret, is_enabled=False)
        db.add(tfa)

    db.commit()
    return {"secret": secret, "provisioning_uri": provisioning_uri}


@router.post("/2fa/enable")
def two_factor_enable(req: TwoFactorEnableRequest, current_user_id: str = Depends(get_current_user_id), db: Session = Depends(get_db)):
    """Enable 2FA after verifying a TOTP code. Returns backup codes (shown once)."""
    tfa = get_user_tfa(db, current_user_id)
    if not tfa or not tfa.secret:
        raise HTTPException(status_code=400, detail="No 2FA setup found. Run /auth/2fa/setup first.")

    if not verify_totp_code(tfa.secret, req.code.strip()):
        raise HTTPException(
            status_code=400,
            detail="Invalid verification code. Make sure your authenticator app is synced.",
        )

    # Generate and store backup codes (hashed)
    plain_codes = generate_backup_codes(8)
    tfa.backup_codes = [{"code": hash_backup_code(c), "used": False} for c in plain_codes]
    tfa.is_enabled = True
    db.add(tfa)
    db.commit()

    return {
        "message": "Two-factor authentication enabled.",
        "backup_codes": plain_codes,  # shown to the user exactly once
        "warning": "Save these backup codes somewhere safe. They cannot be retrieved again.",
    }


@router.post("/2fa/disable")
def two_factor_disable(req: TwoFactorDisableRequest, current_user_id: str = Depends(get_current_user_id), db: Session = Depends(get_db)):
    """Disable 2FA after confirming the user's password."""
    user = db.query(User).filter(User.id == current_user_id).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Invalid password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    tfa = get_user_tfa(db, current_user_id)
    if tfa:
        tfa.is_enabled = False
        tfa.secret = ""
        tfa.backup_codes = None
        db.add(tfa)
        db.commit()

    return {"message": "Two-factor authentication disabled."}


@router.get("/me")
def get_me(db: Session = Depends(get_db)):
    """Quick health check for the auth system (open for demo)."""
    return {"status": "auth system online"}
