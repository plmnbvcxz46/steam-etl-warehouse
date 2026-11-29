"""项目里所有固定路径的唯一出处。其他模块从这里导入，不要自己再算根目录。"""

from pathlib import Path

# 本文件在 <根目录>/src/common/ 下，往上三级就是项目根目录
PROJECT_ROOT = Path(__file__).resolve().parents[2]

ENV_PATH = PROJECT_ROOT / ".env"  # 密钥和数据库账号，不入 git
SQL_DIR = PROJECT_ROOT / "src" / "etl" / "warehouse" / "sql"  # MySQL 的建表、视图文件

DATA_DIR = PROJECT_ROOT / "data"
SOURCE_DIR = DATA_DIR / "source"  # 外部原件
LOG_DIR = DATA_DIR / "logs"
DB_PATH = DATA_DIR / "steam.db"
FROZEN_MODEL_PATH = DATA_DIR / "models" / "frozen.joblib"  # 冻结的模型，model.analysis.calibration 写，查询读
FIGURES_DIR = PROJECT_ROOT / "docs" / "figures" / "model"  # model/viz 画的模型训练图；FineBI 截图在 docs/figures/finebi/
