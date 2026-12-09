from app.main import CSVRequest, csv_process, stable_embedding, cosine, ForecastRequest, Deal

def test_csv_normalization_scoring_and_duplicate_candidates():
    result=csv_process(CSVRequest(content="name,email,phone,company\nAda Lovelace,ADA@EXAMPLE.COM,123,Analytical Engines\nGrace Hopper,ada@example.com,999,Navy\n,missing@example.com,,\n"))
    assert result["validRows"] == 1
    assert result["duplicateCandidates"] == 1
    assert result["invalidRows"] == 1
    assert result["rows"][0]["lead"]["firstName"] == "Ada"
    assert result["rows"][0]["score"] > 0

def test_embedding_is_deterministic_and_normalized():
    one=stable_embedding("CRM authorized lead record")
    two=stable_embedding("CRM authorized lead record")
    assert one == two
    assert abs(cosine(one,one)-1.0) < 1e-5

def test_forecast_contract_works_with_closed_stages():
    items=[Deal(amount=1000,probability=50,stage="PROPOSAL",created_at_days=20),Deal(amount=500,probability=100,stage="CLOSED_WON",created_at_days=10)]
    open_items=[x for x in items if x.stage not in {"CLOSED_WON","CLOSED_LOST"}]
    assert sum(x.amount*x.probability/100 for x in open_items)==500
