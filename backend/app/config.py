"""应用配置：全部通过环境变量注入，提供本地开发默认值。"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # MySQL 连接串（docker-compose 中主机名为 mysql）
    database_url: str = (
        "mysql+pymysql://root:root@127.0.0.1:3306/deepseek_chat?charset=utf8mb4"
    )
    # JWT
    jwt_secret: str = "dev-secret-please-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expire_days: int = 30
    # CORS（本地 Vite 开发）
    cors_origins: str = "http://localhost:5173,http://localhost:3000,http://localhost"
    # DeepSeek（留空使用内置模拟引擎）
    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
