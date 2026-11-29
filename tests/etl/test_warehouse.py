from etl.warehouse.load import LANG_CODES, dedupe_prices, language_rows, split_tags


def test_split_tags_strips_spaces_and_drops_repeats():
    # 真实数据里有带空格的标签，如 "Dystopian "；去掉空格后和前面重名的不要，排名连续
    rows, dropped = split_tags(220, "FPS|Dystopian |Dystopian|Action")
    assert rows == [(220, "FPS", 1), (220, "Dystopian", 2), (220, "Action", 3)]
    assert dropped == 1


def test_split_tags_empty_string_means_no_tags():
    assert split_tags(220, "") == ([], 0)


def test_language_rows_turn_14_columns_into_14_rows():
    shares = [0.01 * i for i in range(len(LANG_CODES))]
    rows = language_rows("train:220:2018-07-01", shares)
    assert len(rows) == 14
    assert rows[1] == ("train:220:2018-07-01", "english", "英语", 0.01)
    assert rows[-1][1:3] == ("other", "其他")


def test_dedupe_prices_keeps_higher_regular_and_marks_last_segment_current():
    # appid 550 的真实情况：同一段同时记成 0 元和 9.99 降 80%；已按 regular 降序排好
    rows = [
        (550, "2020-09-24 17:42:56", "2020-09-28 17:22:33", 9.99, 1.99, 80),
        (550, "2020-09-24 17:42:56", "2020-09-28 17:22:33", 0.0, 0.0, 0),
        (550, "2020-09-28 17:22:33", "2026-11-11 00:00:00", 9.99, 9.99, 0),
        (620, "2021-03-11 21:27:08", "2026-11-11 00:00:00", 9.99, 9.99, 0),
    ]
    out, dropped = dedupe_prices(rows)
    assert dropped == 1
    assert [(r[0], r[3], r[6]) for r in out] == [(550, 9.99, 0), (550, 9.99, 1), (620, 9.99, 1)]
