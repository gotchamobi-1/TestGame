from fastapi import APIRouter, FastAPI
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # 12-factor config; BASE_PATH defaults to the module path so the pod serves
    # correctly even if the env var does not propagate.
    base_path: str = "/echo-check"


settings = Settings()

app = FastAPI(title="echo-check")

router = APIRouter()


@router.get("/health")
def health():
    return {"status": "ok"}


# Serve every route under the module prefix and at root so routing works whether
# or not the platform ingress strips the prefix.
app.include_router(router, prefix=settings.base_path)
app.include_router(router)
