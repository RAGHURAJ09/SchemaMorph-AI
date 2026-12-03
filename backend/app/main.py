"""SchemaMorph AI — FastAPI Application"""
import os
from dotenv import load_dotenv, find_dotenv

load_dotenv(find_dotenv())

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1.router import api_router

app = FastAPI(
    title="SchemaMorph AI",
    description="Analyze and decompose monolithic PostgreSQL schemas into service-oriented designs.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS
origins_env = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000")
allowed_origins = [o.strip() for o in origins_env.split(",")]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routes
app.include_router(api_router, prefix="/api/v1")


@app.get("/health", tags=["System"])
def health_check():
    return {"status": "ok", "service": "SchemaMorph AI"}


@app.get("/v1/models", tags=["System"])
def list_models():
    """Available AI models used by SchemaMorph AI."""
    return {
        "object": "list",
        "data": [
            {
                "id": "gemini-2.0-flash-exp",
                "object": "model",
                "owned_by": "google",
                "capabilities": ["semantic_narration", "domain_naming", "api_boundary_suggestion"],
            },
            {
                "id": "deterministic-louvain",
                "object": "model",
                "owned_by": "schemamorph",
                "capabilities": ["graph_partitioning", "community_detection", "service_boundary_extraction"],
            },
        ],
    }
