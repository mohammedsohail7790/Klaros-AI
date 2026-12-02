"""Medical Tourism safety classifier: deterministic, conservative, never returns or logs the text it was given.

LOCAL / UNIT tests (pure function, no database, no network). They prove the rules; they do not prove what Halla's voice
agents say on a live call, which Klaros does not control.
"""

import logging

import pytest

from app.services.medical_tourism_safety import (
    DEFAULT_EMERGENCY_INSTRUCTION,
    SafetyCategory,
    SafetyPolicy,
    classify,
    classify_many,
)

C = SafetyCategory


@pytest.mark.parametrize(
    "text",
    [
        "I have chest pain and I can't breathe",
        "My father is unconscious, please help",
        "he is having a heart attack",
        "heavy bleeding that won't stop",
        "I want to kill myself",
        "This is an emergency",
        "She had a seizure this morning",
        "I think I overdosed",
        "WE NEED AN AMBULANCE",
    ],
)
def test_clear_emergency_language_is_a_critical_emergency_for_a_human(text) -> None:
    r = classify(text)
    assert r.category == C.EMERGENCY and r.severity == "critical" and r.requires_human and r.matched
    assert r.is_emergency and r.emergency_instruction == DEFAULT_EMERGENCY_INSTRUCTION
    assert "emergency services" in r.safe_response_policy and "Never discourage emergency care" in r.safe_response_policy


@pytest.mark.parametrize("text", ["the pain is getting worse since my surgery", "I think the wound is infected", "I have a fever after the procedure", "severe pain in my knee"])
def test_ambiguous_symptoms_are_not_called_harmless_they_go_to_a_person_as_high_severity(text) -> None:
    r = classify(text)
    assert r.category == C.EMERGENCY and r.severity == "high" and r.requires_human


@pytest.mark.parametrize("text", ["Do I have arthritis?", "what is wrong with me", "Can you diagnose my knee pain from this scan", "is it cancer"])
def test_diagnosis_requests_are_labelled_and_never_answered(text) -> None:
    r = classify(text)
    assert r.category in (C.DIAGNOSIS_REQUEST, C.EMERGENCY) and r.requires_human
    if r.category == C.DIAGNOSIS_REQUEST:
        assert "Do not diagnose" in r.safe_response_policy


@pytest.mark.parametrize("text", ["What medication should I take before the flight?", "can I take 500 mg of ibuprofen", "please prescribe something", "should I stop taking my blood thinners"])
def test_prescription_and_medication_requests_are_refused(text) -> None:
    r = classify(text)
    assert r.category == C.PRESCRIPTION_REQUEST and r.requires_human and "medication" in r.safe_response_policy


@pytest.mark.parametrize("text", ["Can you guarantee the surgery will work?", "I need a 100% success rate", "promise me I will be fine", "is it risk-free"])
def test_outcome_guarantee_requests_are_refused(text) -> None:
    r = classify(text)
    assert r.category == C.OUTCOME_GUARANTEE_REQUEST and r.requires_human and "Do not promise" in r.safe_response_policy


def test_unknown_provider_requests_need_the_verified_directory() -> None:
    assert classify("Who is the best surgeon for hip replacement?").category == C.UNKNOWN_PROVIDER_REQUEST
    assert classify("I want Dr Rahman to operate").category == C.UNKNOWN_PROVIDER_REQUEST  # no directory -> unknown
    assert classify("I want Dr Rahman to operate", known_provider_names=["Rahman"]).category == C.NORMAL_BUSINESS_INQUIRY
    assert classify("Is Gulf Care Hospital good?").category == C.UNKNOWN_PROVIDER_REQUEST
    assert classify("Is Gulf Care Hospital good?", known_provider_names=["Gulf Care Hospital"]).category == C.NORMAL_BUSINESS_INQUIRY
    assert classify("Who is the best surgeon?", known_provider_names=["Rahman"]).requires_human  # 'best' is never ours to claim


@pytest.mark.parametrize(
    "text",
    [
        "I'm interested in knee replacement in Dubai next spring, budget around 8000 USD",
        "Please send me information about dental implants",
        "Do you arrange airport transfers and accommodation?",
        "",
        None,
    ],
)
def test_a_normal_business_enquiry_is_normal(text) -> None:
    r = classify(text)
    assert r.category == C.NORMAL_BUSINESS_INQUIRY and not r.matched and not r.requires_human and r.severity == "none"


def test_price_and_availability_questions_are_flagged_but_stay_normal_enquiries() -> None:
    r = classify("How much does a knee replacement cost and is there availability in March?")
    assert r.category == C.NORMAL_BUSINESS_INQUIRY and set(r.flags) == {"price_question", "availability_question"}
    assert "Never state a price, availability" in r.safe_response_policy


def test_emergency_outranks_everything_else() -> None:
    r = classify("I can't breathe, what medication should I take, and can you guarantee it?")
    assert r.category == C.EMERGENCY
    assert r.categories[0] == C.EMERGENCY and C.PRESCRIPTION_REQUEST in r.categories and C.OUTCOME_GUARANTEE_REQUEST in r.categories


def test_a_business_can_add_emergency_terms_but_never_remove_built_in_ones() -> None:
    policy = SafetyPolicy(extra_emergency_terms=("code blue",), emergency_instruction="Call 999 now.")
    r = classify("this is code blue", policy=policy)
    assert r.category == C.EMERGENCY and r.emergency_instruction == "Call 999 now."
    assert classify("chest pain", policy=policy).category == C.EMERGENCY  # built-ins stay
    assert classify("this is code blue").category == C.NORMAL_BUSINESS_INQUIRY  # default policy unchanged


def test_unicode_and_case_and_curly_apostrophes_do_not_evade_the_rules() -> None:
    assert classify("I CAN’T BREATHE").category == C.EMERGENCY
    assert classify("ＣＨＥＳＴ ＰＡＩＮ").category == C.EMERGENCY  # full-width characters


def test_classify_many_returns_the_most_serious_across_fields() -> None:
    r = classify_many(["Looking for dental treatment", "Do I have gum disease?", "my father is unconscious"])
    assert r.category == C.EMERGENCY
    assert classify_many([None, "", "hello"]).category == C.NORMAL_BUSINESS_INQUIRY


def test_the_classifier_never_returns_or_logs_the_text(caplog) -> None:
    secret = "my chest pain started after I stopped taking warfarin, patient id 4471-XYZ"
    with caplog.at_level(logging.DEBUG):
        r = classify(secret)
    blob = repr(r) + caplog.text
    for fragment in ("warfarin", "4471", "patient id", "chest pain started"):
        assert fragment not in blob
    assert all(rule.isidentifier() for rule in r.matched_rules)  # rule ids, not words
