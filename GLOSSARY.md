# Attendance

Records who attended each meeting of a university class, using face recognition, with the lecturer having the final say.

## Language

### Classes and people

**Class**:
One course section taught by one lecturer in one semester.
_Avoid_: Course, group

**Roster**:
The students who belong to a class, whether imported from the university's list, added by the lecturer, or admitted through a join request.
_Avoid_: Student list, enrollment (which means face enrollment to most readers)

**Join Request**:
A student's request to be added to the roster of a class they are not in. It has no effect until the lecturer approves it.
_Avoid_: Registration, sign-up

**Face Enrollment**:
A student's one-time guided scan of their face from several angles, given with consent, that later check-ins are compared against.
_Avoid_: Registration, face scan

**Phone Link**:
Signing a student in on their phone with a one-time code taken from a browser where they already signed in with their school account.
_Avoid_: Pairing, device registration

### Taking attendance

**Session**:
One meeting of a class for which attendance is taken.
_Avoid_: Lesson, class

**Check-in**:
A student recording their own attendance at a session from their phone. Its time, compared with the session's scheduled start, decides whether they are present or late.
_Avoid_: Registration, scan

**Walk-up Check-in**:
A check-in made without signing in: the face alone tells which student it is, among the classes open at that moment.
_Avoid_: Anonymous check-in, guest check-in

**Flagged Check-in**:
A check-in with something suspicious about it, set aside for the lecturer to review.
_Avoid_: Failed check-in, rejected check-in

**Class Photo**:
A photo of the room taken by the lecturer to cross-check who checked in.
_Avoid_: Scan, group selfie

**Closed Session**:
A session that no longer accepts check-ins. Its attendance can still change through a correction or an accepted appeal.
_Avoid_: Locked, finalised

### Exceptions

**Leave Request**:
A student's request, made before a session starts, to be excused from it. The lecturer approves or rejects it.
_Avoid_: Appeal, absence request

**Excused**:
The attendance status of a student who had permission to miss a session and did not attend it.
_Avoid_: On leave, absent with permission

**Appeal**:
A student's claim that their recorded attendance for a session is wrong. The lecturer accepts or rejects it.
_Avoid_: Complaint, leave request

**Correction**:
A lecturer's direct change to a student's attendance, with a reason. The student can see who changed it and why.
_Avoid_: Override, manual edit
