---
id: verification_map
name: Verification map
kind: guide
relates_to:
- specification:knowledge_access
- specification:document_review_workflow
- specification:delivery_requirements
- specification:identity_boundary
---
# Verification boundaries

Native tests cover local read isolation and policy helpers. Missing integration
coverage includes token verification, browser sessions, concurrent persistence,
durable job journal rollback, provider timeout reconciliation and deployment
recovery. Authored criteria describe obligations; only an executed test report can
establish results. No observed deployment records are synthesized in this fixture.
