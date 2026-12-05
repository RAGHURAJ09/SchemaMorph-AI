"""
Google OAuth authentication endpoints.

Flows supported:
1. Server-side redirect (GET /auth/google/login -> Google callback)
2. Frontend popup / Google Identity Services (POST /auth/google/verify)
"""

import os
from urllib.parse import urlencode
from dotenv import load_dotenv, find_dotenv

load_dotenv(find_dotenv())

import httpx
from fastapi import APIRouter, HTTPException, Query, Request, Depends, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

from app.api.dependencies import get_db
from app.models.database import User
from app.core.security import create_access_token, create_temp_token
from app.api.v1.auth import get_user_tfa

router = APIRouter(prefix="/auth/google", tags=["Auth - Google"])

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")
GOOGLE_REDIRECT_URI = os.getenv("GOOGLE_REDIRECT_URI")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"


class GoogleVerifyRequest(BaseModel):
    credential: str  # ID token from Google Identity Services


class GoogleLoginResponse(BaseModel):
    auth_url: str


def _require_google_env():
    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Google OAuth is not configured on the server.",
        )


@router.get("/login", response_model=GoogleLoginResponse)
def google_login(request: Request):
    """
    Step 1 of server-side redirect flow: redirect the browser to Google.
    Includes prompt=select_account so the account chooser always appears.
    """
    _require_google_env()

    params = {
        "client_id": GOOGLE_CLIENT_ID,
        "redirect_uri": GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "access_type": "offline",
        "prompt": "select_account",
    }
    query = urlencode(params)
    auth_url = f"{GOOGLE_AUTH_URL}?{query}"
    return {"auth_url": auth_url}


@router.get("/callback")
def google_callback(
    code: str = Query(...),
    db: Session = Depends(get_db),
):
    """
    Step 2 of server-side redirect flow: Google redirects back with an authorization code.
    Exchanges the code for tokens, verifies the ID token, finds or creates the user,
    and issues a SchemaMorph JWT (or a temp token if 2FA is enabled).
    Redirects back to the frontend with the token.
    """
    _require_google_env()

    # Exchange authorization code for tokens
    token_data = {
        "code": code,
        "client_id": GOOGLE_CLIENT_ID,
        "client_secret": GOOGLE_CLIENT_SECRET,
        "redirect_uri": GOOGLE_REDIRECT_URI,
        "grant_type": "authorization_code",
    }

    try:
        with httpx.Client(timeout=30.0) as client:
            token_resp = client.post(GOOGLE_TOKEN_URL, data=token_data)
            token_resp.raise_for_status()
            tokens = token_resp.json()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to exchange code with Google: {exc}",
        )

    id_token_value = tokens.get("id_token")
    if not id_token_value:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Google did not return an ID token.",
        )

    # Verify the ID token
    try:
        idinfo = id_token.verify_oauth2_token(
            id_token_value, google_requests.Request(), GOOGLE_CLIENT_ID
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid Google ID token: {exc}",
        )

    google_sub = idinfo.get("sub")
    email = idinfo.get("email")
    email_verified = idinfo.get("email_verified", False)
    picture = idinfo.get("picture")
    given_name = idinfo.get("given_name")
    family_name = idinfo.get("family_name")

    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account has no email address.",
        )

    # Find existing user by google_id or email
    user = db.query(User).filter(User.google_id == google_sub).first()
    if not user:
        user = db.query(User).filter(User.email == email.lower()).first()

    if user:
        # Link Google account if not already linked
        if user.provider == "local" and not user.google_id:
            user.provider = "google"
            user.google_id = google_sub
            user.profile_picture = picture
            if given_name:
                user.first_name = given_name
            if family_name:
                user.last_name = family_name
            db.add(user)
            db.commit()
            db.refresh(user)
    else:
        # Create new Google user
        user = User(
            email=email.lower(),
            provider="google",
            google_id=google_sub,
            profile_picture=picture,
            first_name=given_name,
            last_name=family_name,
            password_hash=None,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    # Check 2FA
    tfa = get_user_tfa(db, user.id)
    if tfa and tfa.is_enabled:
        temp_token = create_temp_token(user_id=user.id)
        redirect_url = (
            f"{FRONTEND_URL}/auth/google/callback"
            f"?requires_2fa=true&temp_token={temp_token}&user_id={user.id}&email={user.email}"
        )
    else:
        access_token = create_access_token(user.id)
        redirect_url = (
            f"{FRONTEND_URL}/auth/google/callback"
            f"?access_token={access_token}&email={user.email}"
        )

    return RedirectResponse(url=redirect_url)


@router.post("/verify")
def google_verify(req: GoogleVerifyRequest, db: Session = Depends(get_db)):
    """
    Frontend popup flow: verify a Google ID token (credential) sent from the browser.
    Returns a SchemaMorph JWT (or temp token if 2FA is enabled).
    """
    _require_google_env()

    try:
        idinfo = id_token.verify_oauth2_token(
            req.credential, google_requests.Request(), GOOGLE_CLIENT_ID
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid Google ID token: {exc}",
        )

    google_sub = idinfo.get("sub")
    email = idinfo.get("email")
    picture = idinfo.get("picture")
    given_name = idinfo.get("given_name")
    family_name = idinfo.get("family_name")

    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account has no email address.",
        )

    # Find existing user by google_id or email
    user = db.query(User).filter(User.google_id == google_sub).first()
    if not user:
        user = db.query(User).filter(User.email == email.lower()).first()

    if user:
        if user.provider == "local" and not user.google_id:
            user.provider = "google"
            user.google_id = google_sub
            user.profile_picture = picture
            if given_name:
                user.first_name = given_name
            if family_name:
                user.last_name = family_name
            db.add(user)
            db.commit()
            db.refresh(user)
    else:
        user = User(
            email=email.lower(),
            provider="google",
            google_id=google_sub,
            profile_picture=picture,
            first_name=given_name,
            last_name=family_name,
            password_hash=None,
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    # Check 2FA
    tfa = get_user_tfa(db, user.id)
    if tfa and tfa.is_enabled:
        temp_token = create_temp_token(user_id=user.id)
        return {
            "requires_2fa": True,
            "temp_token": temp_token,
            "user_id": user.id,
            "email": user.email,
            "access_token": None,
        }

    access_token = create_access_token(user.id)
    return {
        "requires_2fa": False,
        "access_token": access_token,
        "token_type": "bearer",
        "email": user.email,
        "user_id": user.id,
    }
