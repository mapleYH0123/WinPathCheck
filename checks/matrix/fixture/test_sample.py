def test_round_trip(tmp_path):
    file = tmp_path / "sample.txt"
    message = "台北, 서울, 東京"
    file.write_text(message, encoding="utf-8")
    assert file.read_text(encoding="utf-8") == message
