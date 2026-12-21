import os
from dotenv import load_dotenv

# Load environment variables from .env file if present
load_dotenv()

from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlmodel import Session

from backend.auth import require_auth
from backend.database import init_db, engine
from backend.seed import seed_database
from backend.routers import auth, items, trips, receipts, analytics

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize database tables and run schema migrations
    init_db()
    if os.getenv("AUTO_SEED", "false").lower() == "true":
        with Session(engine) as session:
            seed_database(session)
    yield

app = FastAPI(
    title="Groseri Kart API",
    description="Home Grocery & Price Tracker for Indian Households with AI Receipt Audit",
    version="2.0.0",
    lifespan=lifespan
)

# Enable CORS for local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routers
app.include_router(auth.router, prefix="/api")
auth_deps = [Depends(require_auth)]
app.include_router(items.router, prefix="/api", dependencies=auth_deps)
app.include_router(trips.router, prefix="/api", dependencies=auth_deps)
app.include_router(receipts.router, prefix="/api", dependencies=auth_deps)
app.include_router(analytics.router, prefix="/api", dependencies=auth_deps)

@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "app": "Groseri Kart",
        "gemini_configured": bool(os.environ.get("GEMINI_API_KEY")),
    }

# Static file serving & SPA fallback
possible_static_dirs = [
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")),
    os.path.abspath(os.path.join(os.path.dirname(__file__), "dist")),
    "/app/frontend/dist",
    "./frontend/dist"
]

static_dir = next((d for d in possible_static_dirs if os.path.isdir(d)), None)

if static_dir and os.path.isdir(static_dir):
    assets_dir = os.path.join(static_dir, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api"):
            raise HTTPException(status_code=404, detail="API route not found")
        file_path = os.path.join(static_dir, full_path)
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        index_path = os.path.join(static_dir, "index.html")
        if os.path.isfile(index_path):
            return FileResponse(index_path)
        return {"status": "Groseri Kart API running"}
else:
    @app.get("/")
    async def index():
        return {
            "status": "Groseri Kart API running",
            "docs": "/docs",
            "message": "Frontend not yet built into dist/"
        }
