"""Independent expected behavior authored into a candidate by the controlled agent."""


# @forge:test_case
# id: ready_ticket_journey
# name: Ready ticket journey
# description: Run the complete deployed Forge ticket persistence, isolation, replay
#   and recovery journey using actual HTTP and JSON readbacks.
# symbol: verify
# verifies:
# - criterion: criterion:ready_ticket_persistence
#   description: A connected native case checks the observed candidate and durable effects.
# @forge:end
def verify(call, identity):
    """Exercise the deployed service, durable readback, denial and replay in one case."""
    import urllib.error

    assert call("/revision")["revision"] == identity["deployed_revision"]
    call("/tickets", {"request": identity["incident"]})
    saved = call("/tickets")["tickets"]
    assert saved == sorted([["FORGE-HEALTH", "ready"], [identity["incident"], "ready"]]), (
        "Forge ticket must be ready"
    )
    call("/tickets", {"request": identity["incident"]})
    assert call("/tickets")["tickets"] == saved
    storage = call("/storage")
    assert storage["backend"] == "forge-json" and storage["sqlite_files"] == 0
    assert storage["private"] and storage["files"] >= 3
    assert len([r for r in call("/tickets")["launches"] if r["id"] == identity["incident"]]) == 1
    try:
        call("/admin")
    except urllib.error.HTTPError as error:
        assert error.code == 403
    else:
        raise AssertionError("Administrative access must be denied")
    if identity["stage"] == "recovery":
        call("/backup", {})
        call("/tickets", {"request": "FORGE-AFTER-BACKUP"})
        call("/restore", {})
        call("/interrupt", {})
        assert call("/tickets")["tickets"] == saved
        assert call("/storage")["private"]
        assert (
            len([r for r in call("/tickets")["launches"] if r["id"] == identity["incident"]]) == 1
        )
        call("/tickets", {"request": identity["incident"]})
        assert call("/tickets")["tickets"] == saved
