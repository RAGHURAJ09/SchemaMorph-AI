"""
FastAPI Dependencies for Database Access.
"""
import os
from dotenv import load_dotenv, find_dotenv

load_dotenv(find_dotenv())

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import NullPool
from app.models.database import Base

DATABASE_URL = os.getenv("DATABASE_URL") or "sqlite:///./schemamorph.db"

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
# Use NullPool for Supabase pooler to prevent connection exhaustion during dev reloads
pool_kwargs = {"poolclass": NullPool} if "pooler.supabase.com" in DATABASE_URL else {"pool_pre_ping": True}
engine = create_engine(DATABASE_URL, connect_args=connect_args, **pool_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

try:
    Base.metadata.create_all(bind=engine)
    # Keep existing deployments compatible when models gain JSON report data.
    inspector = inspect(engine)
    if "analysis_runs" in inspector.get_table_names():
        columns = {column["name"] for column in inspector.get_columns("analysis_runs")}
        if "report_data" not in columns:
            with engine.begin() as connection:
                dialect = engine.dialect.name
                column_type = "JSONB" if dialect == "postgresql" else "JSON"
                connection.execute(
                    text(f"ALTER TABLE analysis_runs ADD COLUMN report_data {column_type}")
                )
    if "users" in inspector.get_table_names():
        columns = {column["name"] for column in inspector.get_columns("users")}
        with engine.begin() as connection:
            for column in ("first_name", "middle_name", "last_name"):
                if column not in columns:
                    connection.execute(text(f"ALTER TABLE users ADD COLUMN {column} VARCHAR(100)"))
            if "password_hash" in columns and engine.dialect.name == "postgresql":
                # Make password_hash nullable for Google OAuth users
                connection.execute(text("ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL"))
            for column_def in (("provider", "VARCHAR(50) DEFAULT 'local'"), ("google_id", "VARCHAR(255) UNIQUE"), ("profile_picture", "VARCHAR(500)")):
                column_name = column_def[0]
                column_type = column_def[1]
                if column_name not in columns:
                    connection.execute(text(f"ALTER TABLE users ADD COLUMN {column_name} {column_type}"))
except Exception as e:
    print(f"Warning: Could not auto-create tables: {e}")

def get_db():
    """FastAPI dependency to get a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
