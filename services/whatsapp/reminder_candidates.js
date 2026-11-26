function toDateKey(record) {
  if (record.visitDate) return String(record.visitDate).slice(0, 10);
  if (!record.createdAt) return '';
  return new Date(record.createdAt).toISOString().slice(0, 10);
}

function isNewerClinicalRecord(candidate, current) {
  const candidateDate = toDateKey(candidate);
  const currentDate = toDateKey(current);
  if (candidateDate !== currentDate) return candidateDate > currentDate;

  const candidateCreated = candidate.createdAt ? new Date(candidate.createdAt).getTime() : 0;
  const currentCreated = current.createdAt ? new Date(current.createdAt).getTime() : 0;
  if (candidateCreated !== currentCreated) return candidateCreated > currentCreated;

  return String(candidate.id || '') > String(current.id || '');
}

function selectLatestClinicalRecordsForDate(records, targetDate) {
  const latestByPatient = new Map();
  for (const record of records) {
    if (record.deletedAt) continue;
    const current = latestByPatient.get(record.patientId);
    if (!current || isNewerClinicalRecord(record, current)) {
      latestByPatient.set(record.patientId, record);
    }
  }

  return Array.from(latestByPatient.values()).filter(
    (record) => record.nextAppointmentDate === targetDate,
  );
}

function pickEarlierTime(firstTime, secondTime) {
  if (!firstTime) return secondTime || null;
  if (!secondTime) return firstTime;
  return secondTime < firstTime ? secondTime : firstTime;
}

function addAppointmentCandidate(byPatient, row) {
  const existing = byPatient.get(row.patientId);
  if (existing) {
    existing.startTime = pickEarlierTime(existing.startTime, row.startTime);
    return;
  }

  byPatient.set(row.patientId, {
    patientId: row.patientId,
    firstName: row.firstName,
    lastName: row.lastName,
    phone: row.phone || null,
    phoneSecondary: row.phoneSecondary || null,
    appointmentDate: row.appointmentDate,
    startTime: row.startTime || null,
    source: 'appointment',
  });
}

function addClinicalRecordCandidate(byPatient, row) {
  const existing = byPatient.get(row.patientId);
  if (existing) {
    existing.source = 'both';
    existing.phone = existing.phone || row.phone || null;
    existing.phoneSecondary = existing.phoneSecondary || row.phoneSecondary || null;
    return;
  }

  byPatient.set(row.patientId, {
    patientId: row.patientId,
    firstName: row.firstName,
    lastName: row.lastName,
    phone: row.phone || null,
    phoneSecondary: row.phoneSecondary || null,
    appointmentDate: row.appointmentDate,
    startTime: null,
    source: 'clinical_record',
  });
}

function compareCandidates(a, b) {
  if (a.startTime && b.startTime && a.startTime !== b.startTime) {
    return a.startTime.localeCompare(b.startTime);
  }
  if (a.startTime && !b.startTime) return -1;
  if (!a.startTime && b.startTime) return 1;
  const nameA = `${a.firstName || ''} ${a.lastName || ''}`.trim();
  const nameB = `${b.firstName || ''} ${b.lastName || ''}`.trim();
  return nameA.localeCompare(nameB, 'es');
}

function mergeReminderCandidates(appointmentRows = [], clinicalRecordRows = []) {
  const byPatient = new Map();
  for (const row of appointmentRows) {
    addAppointmentCandidate(byPatient, row);
  }
  for (const row of clinicalRecordRows) {
    addClinicalRecordCandidate(byPatient, row);
  }
  return Array.from(byPatient.values()).sort(compareCandidates);
}

module.exports = {
  selectLatestClinicalRecordsForDate,
  mergeReminderCandidates,
};
