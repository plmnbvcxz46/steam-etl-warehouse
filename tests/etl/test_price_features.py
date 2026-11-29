from pytest import approx

from etl.pipeline.samples.price_features import (
    EMPTY_FEATURES,
    pick_one_per_time,
    price_features,
    regular_runs,
)

CUTOFF = "2018-07-01"


def test_same_time_keeps_the_one_matching_previous_regular():
    # ITAD 同时跟踪两个购买项：第 2 个时刻有原价 10 和 30 两条，前一段原价是 10
    segments = [
        ("2018-01-01 00:00:00", "2018-02-01 00:00:00", 10, 10, 0),
        ("2018-02-01 00:00:00", "2018-03-01 00:00:00", 10, 5, 50),
        ("2018-02-01 00:00:00", "2018-03-01 00:00:00", 30, 15, 50),
    ]

    kept, unmatched = pick_one_per_time(segments)

    assert kept == segments[:2]
    assert unmatched == 0


def test_long_discount_is_cut_and_last_segment_ends_at_cutoff():
    # 先打 75% 折 40 天（只算 30 天，多出 10 天按原价），再原价到 12 月，截止日切在 7 月 1 日
    segments = [
        ("2018-04-02 00:00:00", "2018-05-12 00:00:00", 10, 2.5, 75),
        ("2018-05-12 00:00:00", "2018-12-01 00:00:00", 10, 10, 0),
    ]

    features = price_features(segments, CUTOFF)

    # 截止日前共 40 + 50 = 90 天；付的钱 30×2.5 + 10×10 + 50×10 = 675
    assert features["price_at_cutoff_usd"] == 10
    assert features["avg_price_usd"] == approx(7.5)
    assert features["frac_time_cut25"] == approx(30 / 90)
    assert features["frac_time_cut75"] == approx(30 / 90)


def test_regular_that_jumps_out_and_back_is_replaced_by_neighbours():
    # Team Fortress 2 的真实记录：一直免费，ITAD 把 2018-05-30 到 11-07 记成付费包的 19.99
    segments = [
        ("2015-06-23 04:11:54", "2018-05-30 23:31:44", 0.0, 0.0, 0),
        ("2018-05-30 23:31:44", "2018-11-07 18:12:21", 19.99, 19.99, 0),
        ("2018-11-07 18:12:21", "2026-11-12 12:41:27", 0.0, 0.0, 0),
    ]

    assert price_features(segments, CUTOFF)["price_at_cutoff_usd"] == 0.0


def test_discount_inside_a_regular_run_does_not_split_it():
    # 记错的一截中间打了一次折，三段原价都是 19.99，算同一截
    segments = [
        ("2018-01-01 00:00:00", "2018-06-01 00:00:00", 0.0, 0.0, 0),
        ("2018-06-01 00:00:00", "2018-06-20 00:00:00", 19.99, 19.99, 0),
        ("2018-06-20 00:00:00", "2018-07-05 00:00:00", 19.99, 4.99, 75),
        ("2018-07-05 00:00:00", "2018-09-01 00:00:00", 19.99, 19.99, 0),
        ("2018-09-01 00:00:00", "2026-11-12 00:00:00", 0.0, 0.0, 0),
    ]

    assert regular_runs(segments)[1] == ("2018-06-01 00:00:00", "2018-09-01 00:00:00", 19.99)
    assert price_features(segments, CUTOFF)["price_at_cutoff_usd"] == 0.0


def test_real_move_to_free_and_long_price_change_are_kept():
    # 真转免费：收费到 2018 年底，之后一直是 0，前后两截不同
    went_free = [
        ("2012-08-21 00:00:00", "2018-12-06 00:00:00", 14.99, 14.99, 0),
        ("2018-12-06 00:00:00", "2026-11-12 00:00:00", 0.0, 0.0, 0),
    ]
    # 超过 180 天的：Precipice of Darkness 从 11.99 降到 7.99，五年后才改回，像真改过价
    long_change = [
        ("2013-01-01 00:00:00", "2014-01-23 00:00:00", 11.99, 11.99, 0),
        ("2014-01-23 00:00:00", "2019-01-03 00:00:00", 7.99, 7.99, 0),
        ("2019-01-03 00:00:00", "2026-11-12 00:00:00", 11.99, 11.99, 0),
    ]

    assert price_features(went_free, CUTOFF)["price_at_cutoff_usd"] == 14.99
    assert price_features(long_change, CUTOFF)["price_at_cutoff_usd"] == 7.99


def test_history_starting_after_cutoff_gives_empty():
    # 训练集里约 51 款：价格记录从截止日之后才有，之前的价格不知道
    segments = [("2019-01-01 00:00:00", "2019-02-01 00:00:00", 10, 10, 0)]

    assert price_features(segments, CUTOFF) == EMPTY_FEATURES
