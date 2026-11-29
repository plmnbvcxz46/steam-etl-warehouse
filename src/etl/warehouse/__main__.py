"""数仓装载的入口：python -m etl.warehouse。建表、逐张装载、建视图，做什么见 warehouse/load.py 开头。"""

from common.log import setup_logging
from etl.warehouse import load

setup_logging("warehouse.log")
load.main()
