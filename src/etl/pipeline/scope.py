"""清洗只重算一款（python -m etl.pipeline --appid，网页现场查询用）时，各脚本共用的两个小工具。

全量时 appid 为 None：读全部、删表重建，和原来一样。
给了 appid：只读这一款，cleaned 表里只删这一款的行再插。各款游戏的清洗互不依赖，
所以结果和全量重建后这一款的行完全一样（tests/test_pipeline_single_appid.py 守着这一点）。
"""


def appid_condition(appid, column="appid", joiner="WHERE"):
    """--appid 时给查询加的条件，返回 (SQL 片段, 参数)；全量时片段为空。

    片段要放在 GROUP BY / ORDER BY 之前；查询里已经有 WHERE 的，joiner 传 "AND"。
    """
    if appid is None:
        return "", ()
    return f" {joiner} {column} = ?", (appid,)


def rewrite_table(conn, table, create_sql, insert_sql, rows, appid):
    """把 rows 写进 cleaned 表，放在一个事务里，中途出错整体撤销、旧数据原样还在。

    全量：删旧表、建新表、写入。--appid：只删这一款的行再写入，表要已经存在（先跑过一次全量）。
    要手动写 BEGIN，因为 sqlite3 模块只在 INSERT 这类语句前才自动开事务，DROP 和 CREATE 不在其列。
    """
    with conn:
        conn.execute("BEGIN")
        if appid is None:
            conn.execute(f"DROP TABLE IF EXISTS {table}")
            conn.execute(create_sql)
        else:
            conn.execute(f"DELETE FROM {table} WHERE appid = ?", (appid,))
        conn.executemany(insert_sql, rows)
