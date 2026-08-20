# FieldForce — PRD

## Problem statement
App for field technicians with a master login that deploys assignments to technicians and takes feedback back to the master.

## User choices
- Auth: Master creates technician accounts; technicians just log in (custom JWT).
- Assignment fields: title, description, location/address, priority, due date, photo attachments.
- Feedback: status (Pending/In Progress/Completed), text notes, photo proof, digital signature, completion time.
- Design: Clean professional (Sage Green / Off-White, iOS-native clean).

## Architecture
- Backend: FastAPI + MongoDB (motor), JWT auth (bcrypt), Emergent Object Storage for photos. Routes under /api.
- Frontend: Expo Router (React Native), role-based routing (master tabs / technician stack). Keyboard-controller, reanimated, react-native-svg (signature), expo-image-picker.
- Signature stored as SVG path JSON in feedback.signature.

## Accounts
- Master (seeded, idempotent): username `aura`, password `aura.4847`.
- Technicians created by master.

## Implemented (2026-08-20)
- Login (role segment), JWT session persistence.
- Master: Assignments list + status filter chips, Technicians list, Create Assignment, Create Technician, FABs.
- Technician: assigned jobs (Active/Completed), assignment detail, feedback submission (status/notes/photos/signature).
- Assignment detail: master read-only feedback view; technician editable feedback + sticky submit.
- Photo upload/download via backend + object storage. Permissions handled (camera/library).
- Backend verified 25/25 tests; frontend E2E verified.

## Backlog (future)
- P1: AI summary of feedback for master; map view of assignment locations.
- P2: Assignment editing/reassignment, technician deactivation, due-date native date picker, search.
