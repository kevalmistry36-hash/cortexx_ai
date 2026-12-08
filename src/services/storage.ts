import { Student, Course, Invoice, PaymentReceipt, PaymentMethod, PaymentStatus, CertificateRecord, PhaseAssignment, PhaseAuditLog, PhaseNumber, PhasePerson, AdmissionLetterRecord } from '../types';
import { INITIAL_COURSES, INITIAL_STUDENTS, INITIAL_INVOICES, INITIAL_RECEIPTS } from '../constants/initialData';
import {
  syncCourseToFirebase,
  deleteCourseFromFirebase,
  syncStudentToFirebase,
  deleteStudentFromFirebase,
  syncInvoiceToFirebase,
  deleteInvoiceFromFirebase,
  syncReceiptToFirebase,
  deleteReceiptFromFirebase,
  syncCertificateToFirebase,
  deleteCertificateFromFirebase,
  syncPhaseAssignmentToFirebase,
  deletePhaseAssignmentFromFirebase,
  batchSavePhaseAssignmentsToFirebase,
  syncAdmissionLetterToFirebase,
  deleteAdmissionLetterFromFirebase,
  pushAllLocalDataToFirebase,
} from './firebase';

const STORAGE_KEYS = {
  COURSES: 'cortexx_courses_v1',
  STUDENTS: 'cortexx_students_v1',
  INVOICES: 'cortexx_invoices_v1',
  RECEIPTS: 'cortexx_receipts_v1',
  CERTIFICATES: 'cortexx_certificates_v1',
  ADMISSION_LETTERS: 'cortexx_admission_letters_v1',
  DEACTIVATED_STUDENTS: 'cortexx_deactivated_students_v1',
  ADMIN_PIN: 'cortexx_admin_pin_v1',
  PHASE_ASSIGNMENTS: 'cortexx_phase_assignments_v1',
  PHASE_AUDIT_LOGS: 'cortexx_phase_audit_logs_v1',
};

const DB_EVENT = 'cortexx-db-change';

function emitChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DB_EVENT));
  }
}

export function subscribeToDbChanges(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(DB_EVENT, callback);
  return () => window.removeEventListener(DB_EVENT, callback);
}

// ----------------- Courses -----------------
export function getCourses(): Course[] {
  if (typeof window === 'undefined') return INITIAL_COURSES;
  const raw = localStorage.getItem(STORAGE_KEYS.COURSES);
  if (!raw) {
    localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(INITIAL_COURSES));
    return INITIAL_COURSES;
  }
  try {
    let courses: Course[] = JSON.parse(raw);
    const hasSixWeekCourse = courses.some(c => c.id === 'course-ai-agents-02' || c.duration.toLowerCase().includes('6 week'));
    const needs5000Update = courses.some(c => c.fee === 5000 && (!c.modules.includes('01. AI Tools & Productivity') || c.modules.includes('08. AI Agents') || c.name === 'Advanced Generative Media & Creative AI'));

    if (hasSixWeekCourse || needs5000Update) {
      courses = courses.filter(c => c.id !== 'course-ai-agents-02' && !c.duration.toLowerCase().includes('6 week'));
      const course5000Index = courses.findIndex(c => c.fee === 5000 || c.id === 'course-practical-ai-foundation-02' || c.id === 'course-generative-media-03');
      const updated5000Course: Course = {
        id: 'course-practical-ai-foundation-02',
        name: 'Practical AI Foundation Course',
        duration: '1 Month',
        mode: '100% Online',
        fee: 5000,
        certificateIncluded: true,
        description: 'Core practical AI training covering tools, prompt engineering, generative image and video, voice synthesis, automation, business marketing, and real-world projects.',
        modules: [
          '01. AI Tools & Productivity',
          '02. Prompt Engineering',
          '03. AI Image Generation',
          '04. AI Video Generation',
          '05. AI Voice & Audio',
          '06. AI Content Creation',
          '07. AI Automation',
          '08. AI for Business & Marketing',
          '09. Real-World Projects',
        ],
      };
      if (course5000Index >= 0) {
        courses[course5000Index] = updated5000Course;
      } else {
        courses.push(updated5000Course);
      }
      localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(courses));
    }
    return courses;
  } catch {
    return INITIAL_COURSES;
  }
}

export function saveCourse(course: Course): Course {
  const courses = getCourses();
  const index = courses.findIndex(c => c.id === course.id);
  if (index >= 0) {
    courses[index] = course;
  } else {
    courses.push(course);
  }
  localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(courses));
  emitChange();
  syncCourseToFirebase(course).catch(() => {});
  return course;
}

export function deleteCourse(courseId: string) {
  const courses = getCourses().filter(c => c.id !== courseId);
  localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(courses));
  emitChange();
  deleteCourseFromFirebase(courseId).catch(() => {});
}

// ----------------- Students -----------------
export function getStudents(): Student[] {
  if (typeof window === 'undefined') return INITIAL_STUDENTS;
  const raw = localStorage.getItem(STORAGE_KEYS.STUDENTS);
  if (!raw) {
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(INITIAL_STUDENTS));
    return INITIAL_STUDENTS;
  }
  try {
    let students: Student[] = JSON.parse(raw);
    const hasLegacyCourse = students.some(s => s.enrolledCourseId === 'course-ai-agents-02');
    if (hasLegacyCourse) {
      students = students.map(s => {
        if (s.enrolledCourseId === 'course-ai-agents-02') {
          return {
            ...s,
            enrolledCourseId: 'course-practical-ai-foundation-02',
            enrolledCourseName: 'Practical AI Foundation Course',
            agreedFee: 5000,
          };
        }
        return s;
      });
      localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
    }
    return students;
  } catch {
    return INITIAL_STUDENTS;
  }
}

export function getNextStudentId(): string {
  const students = getStudents();
  const year = new Date().getFullYear();
  let maxNum = 0;
  students.forEach(s => {
    const match = s.id.match(/COR-STU-(\d{4})-(\d{4})/);
    if (match) {
      const num = parseInt(match[2], 10);
      if (num > maxNum) maxNum = num;
    }
  });
  return `COR-STU-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function getNextEnrollmentId(): string {
  const students = getStudents();
  const year = new Date().getFullYear();
  let maxNum = 0;
  students.forEach(s => {
    const match = s.enrollmentId?.match(/COR-ENR-(\d{4})-(\d{4})/);
    if (match) {
      const num = parseInt(match[2], 10);
      if (num > maxNum) maxNum = num;
    }
  });
  return `COR-ENR-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function saveStudent(student: Student): Student {
  const students = getStudents();
  const index = students.findIndex(s => s.id === student.id);
  const studentToSave: Student = {
    ...student,
    phase: student.phase || 1,
    phaseAssignedPerson: student.phaseAssignedPerson || (student.phase === 2 ? 'Hiren' : student.phase === 3 ? 'Shweta' : 'Keval'),
    phaseAssignedAt: student.phaseAssignedAt || student.enrollmentDate || student.createdAt || new Date().toISOString().split('T')[0],
  };
  if (index >= 0) {
    students[index] = studentToSave;
  } else {
    students.unshift(studentToSave);
  }
  localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));

  // Sync matching invoice if exists, or auto-create one for newly admitted student
  const invoices = getInvoices();
  const invIndex = invoices.findIndex(i => i.studentId === student.id);
  const paid = student.totalPaid || 0;
  const agreedFee = student.agreedFee || 5000;
  const remaining = Math.max(0, agreedFee - paid);

  if (invIndex >= 0) {
    invoices[invIndex] = {
      ...invoices[invIndex],
      studentName: student.name,
      studentPhone: student.phone,
      studentEmail: student.email,
      courseName: student.enrolledCourseName,
      courseFee: agreedFee,
      totalPayable: agreedFee,
      amountPaid: paid,
      remainingBalance: remaining,
      paymentStatus: student.paymentStatus,
    };
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
    syncInvoiceToFirebase(invoices[invIndex]).catch(() => {});
  } else {
    // Generate invoice for newly admitted student so financial books are completely accurate
    const invNumber = getNextInvoiceNumber();
    const newInv: Invoice = {
      invoiceNumber: invNumber,
      invoiceDate: student.enrollmentDate || new Date().toISOString().split('T')[0],
      studentId: student.id,
      studentName: student.name,
      studentPhone: student.phone,
      studentEmail: student.email,
      enrollmentId: student.enrollmentId,
      courseName: student.enrolledCourseName,
      courseDuration: '1 Month',
      courseFee: agreedFee,
      discount: 0,
      totalPayable: agreedFee,
      amountPaid: paid,
      remainingBalance: remaining,
      paymentMethod: 'UPI',
      paymentStatus: student.paymentStatus,
      notes: student.notes,
      createdAt: student.createdAt || new Date().toISOString(),
    };
    invoices.unshift(newInv);
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
    syncInvoiceToFirebase(newInv).catch(() => {});

    if (paid > 0) {
      const receipts = getReceipts();
      const recNumber = getNextReceiptNumber();
      const newRec: PaymentReceipt = {
        receiptNumber: recNumber,
        invoiceNumber: invNumber,
        studentId: student.id,
        studentName: student.name,
        paymentDate: student.enrollmentDate || new Date().toISOString().split('T')[0],
        amountReceived: paid,
        paymentMethod: 'UPI',
        remainingBalanceAfter: remaining,
        transactionRef: `ADM/${Date.now().toString().slice(-6)}/COR`,
        notes: 'Initial admission fee payment',
        createdAt: new Date().toISOString(),
      };
      receipts.unshift(newRec);
      localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(receipts));
      syncReceiptToFirebase(newRec).catch(() => {});
    }
  }

  emitChange();
  syncStudentToFirebase(studentToSave).catch(() => {});
  syncPhaseAssignmentToFirebase({
    studentId: studentToSave.id,
    studentName: studentToSave.name,
    phase: studentToSave.phase || 1,
    assignedPerson: studentToSave.phaseAssignedPerson || (studentToSave.phase === 2 ? 'Hiren' : studentToSave.phase === 3 ? 'Shweta' : 'Keval'),
    assignedAt: studentToSave.phaseAssignedAt || new Date().toISOString().split('T')[0],
    updatedAt: new Date().toISOString(),
    updatedBy: studentToSave.phaseUpdatedBy || 'admin',
  }).catch(() => {});
  ensureAdmissionLetterForStudent(studentToSave);
  return studentToSave;
}

export function updateStudentFeeStatus(
  studentId: string,
  newStatus: PaymentStatus,
  customPaid?: number
): Student | null {
  const students = getStudents();
  const index = students.findIndex(s => s.id === studentId);
  if (index === -1) return null;

  const current = students[index];
  const fee = current.agreedFee || 5000;
  let paid = current.totalPaid;

  if (customPaid !== undefined) {
    paid = customPaid;
  } else if (newStatus === 'paid') {
    paid = fee;
  } else if (newStatus === 'unpaid') {
    paid = 0;
  }

  const updated: Student = {
    ...current,
    paymentStatus: newStatus,
    totalPaid: paid,
  };

  students[index] = updated;
  localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));

  // Sync Invoice
  const invoices = getInvoices();
  const invIndex = invoices.findIndex(i => i.studentId === studentId);
  const remaining = Math.max(0, fee - paid);

  if (invIndex >= 0) {
    invoices[invIndex] = {
      ...invoices[invIndex],
      amountPaid: paid,
      remainingBalance: remaining,
      paymentStatus: newStatus,
    };
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
    syncInvoiceToFirebase(invoices[invIndex]).catch(() => {});
  } else {
    const invNumber = getNextInvoiceNumber();
    const newInv: Invoice = {
      invoiceNumber: invNumber,
      invoiceDate: current.enrollmentDate || new Date().toISOString().split('T')[0],
      studentId: current.id,
      studentName: current.name,
      studentPhone: current.phone,
      studentEmail: current.email,
      enrollmentId: current.enrollmentId,
      courseName: current.enrolledCourseName,
      courseDuration: '1 Month',
      courseFee: fee,
      discount: 0,
      totalPayable: fee,
      amountPaid: paid,
      remainingBalance: remaining,
      paymentMethod: 'UPI',
      paymentStatus: newStatus,
      notes: `Fee status updated to ${newStatus}`,
      createdAt: new Date().toISOString(),
    };
    invoices.unshift(newInv);
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
    syncInvoiceToFirebase(newInv).catch(() => {});
  }

  // Sync receipts if needed
  const receipts = getReceipts();
  if (newStatus === 'paid' && paid > 0) {
    const hasReceipt = receipts.some(r => r.studentId === studentId);
    if (!hasReceipt) {
      const inv = invoices.find(i => i.studentId === studentId);
      const newRec: PaymentReceipt = {
        receiptNumber: getNextReceiptNumber(),
        invoiceNumber: inv?.invoiceNumber || 'COR-INV-SYNC',
        studentId: current.id,
        studentName: current.name,
        paymentDate: new Date().toISOString().split('T')[0],
        amountReceived: paid,
        paymentMethod: 'UPI',
        remainingBalanceAfter: 0,
        transactionRef: `STATUS/${Date.now().toString().slice(-6)}`,
        notes: 'Full payment cleared via Fee Status update',
        createdAt: new Date().toISOString(),
      };
      receipts.unshift(newRec);
      localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(receipts));
      syncReceiptToFirebase(newRec).catch(() => {});
    }
  } else if (newStatus === 'unpaid') {
    const toDelete = receipts.filter(r => r.studentId === studentId);
    const filtered = receipts.filter(r => r.studentId !== studentId);
    localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(filtered));
    toDelete.forEach(r => deleteReceiptFromFirebase(r.receiptNumber).catch(() => {}));
  }

  emitChange();
  syncStudentToFirebase(updated).catch(() => {});
  return updated;
}

export function deleteStudent(studentId: string, deleteAssociatedFinancials: boolean = true) {
  const students = getStudents().filter(s => s.id !== studentId);
  localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
  deleteStudentFromFirebase(studentId).catch(() => {});
  deletePhaseAssignmentFromFirebase(studentId).catch(() => {});

  if (deleteAssociatedFinancials) {
    const invsToDelete = getInvoices().filter(i => i.studentId === studentId);
    const invoices = getInvoices().filter(i => i.studentId !== studentId);
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
    invsToDelete.forEach(i => deleteInvoiceFromFirebase(i.invoiceNumber).catch(() => {}));

    const recsToDelete = getReceipts().filter(r => r.studentId === studentId);
    const receipts = getReceipts().filter(r => r.studentId !== studentId);
    localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(receipts));
    recsToDelete.forEach(r => deleteReceiptFromFirebase(r.receiptNumber).catch(() => {}));

    const lettersToDelete = getAdmissionLetters().filter(l => l.studentId === studentId);
    const letters = getAdmissionLetters().filter(l => l.studentId !== studentId);
    localStorage.setItem(STORAGE_KEYS.ADMISSION_LETTERS, JSON.stringify(letters));
    lettersToDelete.forEach(l => deleteAdmissionLetterFromFirebase(l.id).catch(() => {}));
  }

  emitChange();
}

// ----------------- Admission Letters -----------------
export function getAdmissionLetters(): AdmissionLetterRecord[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(STORAGE_KEYS.ADMISSION_LETTERS);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function getNextAdmissionLetterNumber(): string {
  const letters = getAdmissionLetters();
  const year = new Date().getFullYear();
  let maxNum = 0;
  letters.forEach(l => {
    const match = (l.letterNumber || l.id || '').match(/COR-ADM-(\d{4})-(\d{4})/);
    if (match) {
      const num = parseInt(match[2], 10);
      if (num > maxNum) maxNum = num;
    }
  });
  return `COR-ADM-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function saveAdmissionLetter(letter: AdmissionLetterRecord): AdmissionLetterRecord {
  const letters = getAdmissionLetters();
  const index = letters.findIndex(l => l.id === letter.id || l.studentId === letter.studentId);
  const updated: AdmissionLetterRecord = {
    ...letter,
    updatedAt: new Date().toISOString(),
  };
  if (index >= 0) {
    letters[index] = updated;
  } else {
    letters.unshift(updated);
  }
  localStorage.setItem(STORAGE_KEYS.ADMISSION_LETTERS, JSON.stringify(letters));
  emitChange();
  syncAdmissionLetterToFirebase(updated).catch(() => {});
  return updated;
}

export function deleteAdmissionLetter(id: string): void {
  const letters = getAdmissionLetters().filter(l => l.id !== id);
  localStorage.setItem(STORAGE_KEYS.ADMISSION_LETTERS, JSON.stringify(letters));
  emitChange();
  deleteAdmissionLetterFromFirebase(id).catch(() => {});
}

export function ensureAdmissionLetterForStudent(student: Student): AdmissionLetterRecord {
  const letters = getAdmissionLetters();
  const courses = getCourses();
  const course = courses.find(c => c.id === student.enrolledCourseId || c.name === student.enrolledCourseName) || courses[0];
  const existingIndex = letters.findIndex(l => l.studentId === student.id);

  if (existingIndex >= 0) {
    const existing = letters[existingIndex];
    const synced: AdmissionLetterRecord = {
      ...existing,
      studentName: student.name,
      studentPhone: student.phone,
      studentEmail: student.email,
      enrollmentId: student.enrollmentId,
      courseId: student.enrolledCourseId || course?.id || '',
      courseName: student.enrolledCourseName || course?.name || '1-Month Practical AI Course',
      courseDuration: course?.duration || existing.courseDuration || '1 Month',
      courseMode: course?.mode || existing.courseMode || '100% Online',
      agreedFee: student.agreedFee,
      amountPaid: student.totalPaid,
      paymentStatus: student.paymentStatus,
      enrollmentDate: student.enrollmentDate,
      assignedMentor: student.phaseAssignedPerson || existing.assignedMentor || 'Keval',
      updatedAt: new Date().toISOString(),
    };
    letters[existingIndex] = synced;
    localStorage.setItem(STORAGE_KEYS.ADMISSION_LETTERS, JSON.stringify(letters));
    syncAdmissionLetterToFirebase(synced).catch(() => {});
    return synced;
  }

  const numMatch = student.id.match(/COR-STU-(\d{4})-(\d{4})/);
  const letterNumber = numMatch
    ? `COR-ADM-${numMatch[1]}-${numMatch[2]}`
    : getNextAdmissionLetterNumber();

  const newLetter: AdmissionLetterRecord = {
    id: letterNumber,
    letterNumber,
    studentId: student.id,
    studentName: student.name,
    studentPhone: student.phone,
    studentEmail: student.email,
    enrollmentId: student.enrollmentId,
    courseId: student.enrolledCourseId || course?.id || '',
    courseName: student.enrolledCourseName || course?.name || '1-Month Practical AI Course',
    courseDuration: course?.duration || '1 Month',
    courseMode: course?.mode || '100% Online',
    agreedFee: student.agreedFee || course?.fee || 5000,
    amountPaid: student.totalPaid || 0,
    paymentStatus: student.paymentStatus || 'unpaid',
    enrollmentDate: student.enrollmentDate || new Date().toISOString().split('T')[0],
    batchStartDate: student.enrollmentDate || new Date().toISOString().split('T')[0],
    batchTiming: '7:00 PM - 8:30 PM IST (Mon - Sat)',
    assignedMentor: student.phaseAssignedPerson || (student.phase === 2 ? 'Hiren' : student.phase === 3 ? 'Shweta' : 'Keval'),
    status: 'pending',
    notes: 'Official Course Admission & Welcome Letter',
    createdAt: student.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  letters.unshift(newLetter);
  localStorage.setItem(STORAGE_KEYS.ADMISSION_LETTERS, JSON.stringify(letters));
  syncAdmissionLetterToFirebase(newLetter).catch(() => {});
  return newLetter;
}

// ----------------- Certificates -----------------
export function getCertificates(): CertificateRecord[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(STORAGE_KEYS.CERTIFICATES);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveCertificate(cert: CertificateRecord): void {
  const certs = getCertificates();
  const index = certs.findIndex(c => c.id === cert.id || (c.studentId === cert.studentId && c.courseName === cert.courseName));
  if (index >= 0) {
    certs[index] = cert;
  } else {
    certs.unshift(cert);
  }
  localStorage.setItem(STORAGE_KEYS.CERTIFICATES, JSON.stringify(certs));
  emitChange();
  syncCertificateToFirebase(cert).catch(() => {});
}

export function deleteCertificate(id: string): void {
  const certs = getCertificates().filter(c => c.id !== id);
  localStorage.setItem(STORAGE_KEYS.CERTIFICATES, JSON.stringify(certs));
  emitChange();
  deleteCertificateFromFirebase(id).catch(() => {});
}

export function getNextCertificateNumber(): string {
  const certs = getCertificates();
  const year = new Date().getFullYear();
  const num = certs.length + 1;
  return `COR-CERT-${year}-${num.toString().padStart(4, '0')}`;
}

// ----------------- Deactivated Students Status -----------------
export function getDeactivatedStudents(): string[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(STORAGE_KEYS.DEACTIVATED_STUDENTS);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function isStudentDeactivated(studentId?: string, studentName?: string): boolean {
  if (!studentId && !studentName) return false;
  const deactivated = getDeactivatedStudents();
  if (studentId && deactivated.includes(studentId)) return true;
  if (studentName && deactivated.includes(studentName.trim().toLowerCase())) return true;

  const students = getStudents();
  const found = students.find(
    s => (studentId && s.id === studentId) || (studentName && s.name.trim().toLowerCase() === studentName.trim().toLowerCase())
  );
  return !!(found?.isDeactivated || found?.status === 'deactivated');
}

export function toggleStudentDeactivated(studentId: string, studentName?: string): boolean {
  let deactivated = getDeactivatedStudents();
  const idKey = studentId;
  const nameKey = studentName ? studentName.trim().toLowerCase() : '';

  const isAlreadyDeactivated =
    (idKey ? deactivated.includes(idKey) : false) || (nameKey ? deactivated.includes(nameKey) : false);
  const nextStatus = !isAlreadyDeactivated;

  if (nextStatus) {
    if (idKey && !deactivated.includes(idKey)) deactivated.push(idKey);
    if (nameKey && !deactivated.includes(nameKey)) deactivated.push(nameKey);
  } else {
    deactivated = deactivated.filter(k => k !== idKey && k !== nameKey);
  }

  localStorage.setItem(STORAGE_KEYS.DEACTIVATED_STUDENTS, JSON.stringify(deactivated));

  // Sync students in storage and Firebase
  const students = getStudents();
  let studentUpdated = false;
  const studentsToSync: Student[] = [];
  const updatedStudents = students.map(s => {
    const matchesId = idKey && s.id === idKey;
    const matchesName = nameKey && s.name.trim().toLowerCase() === nameKey;
    if (matchesId || matchesName) {
      studentUpdated = true;
      const updatedStu: Student = {
        ...s,
        isDeactivated: nextStatus,
        status: nextStatus ? ('deactivated' as const) : ('active' as const),
      };
      studentsToSync.push(updatedStu);
      return updatedStu;
    }
    return s;
  });
  if (studentUpdated) {
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(updatedStudents));
    studentsToSync.forEach(s => syncStudentToFirebase(s).catch(() => {}));
  }

  // Sync invoices in storage and Firebase
  const invoices = getInvoices();
  let invoiceUpdated = false;
  const invoicesToSync: Invoice[] = [];
  const updatedInvoices = invoices.map(inv => {
    const matchesId = idKey && inv.studentId === idKey;
    const matchesName = nameKey && inv.studentName.trim().toLowerCase() === nameKey;
    if (matchesId || matchesName) {
      invoiceUpdated = true;
      const updatedInv: Invoice = {
        ...inv,
        isStudentDeactivated: nextStatus,
      };
      invoicesToSync.push(updatedInv);
      return updatedInv;
    }
    return inv;
  });
  if (invoiceUpdated) {
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(updatedInvoices));
    invoicesToSync.forEach(i => syncInvoiceToFirebase(i).catch(() => {}));
  }

  // Sync receipts in storage and Firebase
  const receipts = getReceipts();
  let receiptUpdated = false;
  const receiptsToSync: PaymentReceipt[] = [];
  const updatedReceipts = receipts.map(rec => {
    const matchesId = idKey && rec.studentId === idKey;
    const matchesName = nameKey && rec.studentName.trim().toLowerCase() === nameKey;
    if (matchesId || matchesName) {
      receiptUpdated = true;
      const updatedRec: PaymentReceipt = {
        ...rec,
        isStudentDeactivated: nextStatus,
      };
      receiptsToSync.push(updatedRec);
      return updatedRec;
    }
    return rec;
  });
  if (receiptUpdated) {
    localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(updatedReceipts));
    receiptsToSync.forEach(r => syncReceiptToFirebase(r).catch(() => {}));
  }

  emitChange();
  return nextStatus;
}

export interface BulkStudentInput {
  name: string;
  phone: string;
  email: string;
  courseName?: string;
  enrolledCourseId?: string;
  enrollmentDate?: string;
  amountPaid?: number;
  paymentMethod?: PaymentMethod;
  notes?: string;
}

export function bulkSaveStudents(items: BulkStudentInput[]): {
  addedCount: number;
  students: Student[];
} {
  const currentStudents = getStudents();
  const currentInvoices = getInvoices();
  const currentReceipts = getReceipts();
  const courses = getCourses();
  const defaultCourse = courses[0];
  const year = new Date().getFullYear();

  let maxStuNum = 0;
  currentStudents.forEach(s => {
    const match = s.id.match(/COR-STU-(\d{4})-(\d{4})/);
    if (match) {
      const num = parseInt(match[2], 10);
      if (num > maxStuNum) maxStuNum = num;
    }
  });

  let maxEnrNum = 0;
  currentStudents.forEach(s => {
    const match = s.enrollmentId?.match(/COR-ENR-(\d{4})-(\d{4})/);
    if (match) {
      const num = parseInt(match[2], 10);
      if (num > maxEnrNum) maxEnrNum = num;
    }
  });

  let maxInvNum = 0;
  currentInvoices.forEach(i => {
    const match = i.invoiceNumber.match(/COR-INV-(\d{4})-(\d{4})/);
    if (match) {
      const num = parseInt(match[2], 10);
      if (num > maxInvNum) maxInvNum = num;
    }
  });

  let maxRecNum = 0;
  currentReceipts.forEach(r => {
    const match = r.receiptNumber.match(/COR-REC-(\d{4})-(\d{4})/);
    if (match) {
      const num = parseInt(match[2], 10);
      if (num > maxRecNum) maxRecNum = num;
    }
  });

  const newStudents: Student[] = [];
  const newInvoices: Invoice[] = [];
  const newReceipts: PaymentReceipt[] = [];

  items.forEach(item => {
    maxStuNum++;
    maxEnrNum++;
    const studentId = `COR-STU-${year}-${String(maxStuNum).padStart(4, '0')}`;
    const enrollmentId = `COR-ENR-${year}-${String(maxEnrNum).padStart(4, '0')}`;

    let targetCourse = defaultCourse;
    if (item.enrolledCourseId) {
      const matched = courses.find(c => c.id === item.enrolledCourseId);
      if (matched) targetCourse = matched;
    } else if (item.courseName) {
      const lower = item.courseName.toLowerCase();
      const matched = courses.find(
        c =>
          c.name.toLowerCase().includes(lower) ||
          lower.includes(c.name.toLowerCase()) ||
          (lower.includes('5000') && c.fee === 5000) ||
          (lower.includes('foundation') && c.fee === 5000)
      );
      if (matched) targetCourse = matched;
    }

    const agreedFee = targetCourse.fee;
    const paid = Number(item.amountPaid) || 0;
    const remaining = Math.max(0, agreedFee - paid);

    let status: PaymentStatus = 'unpaid';
    if (remaining === 0 && paid > 0) {
      status = 'paid';
    } else if (paid > 0) {
      status = 'partially_paid';
    }

    const enrollmentDate = item.enrollmentDate || new Date().toISOString().split('T')[0];
    const paymentMethod: PaymentMethod = item.paymentMethod || 'UPI';

    const cleanPhone = item.phone.replace(/\D/g, '').slice(-10);

    const student: Student = {
      id: studentId,
      name: item.name.trim(),
      phone: cleanPhone || '9800000000',
      email: item.email.trim().toLowerCase(),
      enrolledCourseId: targetCourse.id,
      enrolledCourseName: targetCourse.name,
      enrollmentId,
      enrollmentDate,
      agreedFee,
      totalPaid: paid,
      paymentStatus: status,
      notes: item.notes?.trim() || 'Imported via Excel spreadsheet',
      createdAt: new Date().toISOString(),
      phase: 1,
      phaseAssignedPerson: 'Keval',
      phaseAssignedAt: enrollmentDate,
      phaseUpdatedAt: new Date().toISOString(),
      phaseUpdatedBy: 'system_import',
    };

    newStudents.push(student);

    // Auto-create matching invoice
    maxInvNum++;
    const invoiceNumber = `COR-INV-${year}-${String(maxInvNum).padStart(4, '0')}`;
    const invoice: Invoice = {
      invoiceNumber,
      invoiceDate: enrollmentDate,
      studentId,
      studentName: student.name,
      studentPhone: student.phone,
      studentEmail: student.email,
      enrollmentId,
      courseName: targetCourse.name,
      courseDuration: targetCourse.duration,
      courseFee: agreedFee,
      discount: 0,
      totalPayable: agreedFee,
      amountPaid: paid,
      remainingBalance: remaining,
      paymentMethod,
      paymentStatus: status,
      notes: student.notes,
      createdAt: new Date().toISOString(),
    };
    newInvoices.push(invoice);

    // If paid > 0, generate initial payment receipt
    if (paid > 0) {
      maxRecNum++;
      const receiptNumber = `COR-REC-${year}-${String(maxRecNum).padStart(4, '0')}`;
      newReceipts.push({
        receiptNumber,
        invoiceNumber,
        studentId,
        studentName: student.name,
        paymentDate: enrollmentDate,
        amountReceived: paid,
        paymentMethod,
        remainingBalanceAfter: remaining,
        transactionRef: `EXCEL/${Date.now().toString().slice(-6)}/COR`,
        notes: 'Initial admission payment (Excel Bulk Import)',
        createdAt: new Date().toISOString(),
      });
    }
  });

  const updatedStudents = [...newStudents, ...currentStudents];
  const updatedInvoices = [...newInvoices, ...currentInvoices];
  const updatedReceipts = [...newReceipts, ...currentReceipts];

  localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(updatedStudents));
  localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(updatedInvoices));
  localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(updatedReceipts));
  emitChange();

  // Sync all newly imported records to Firebase Firestore
  newStudents.forEach(s => {
    syncStudentToFirebase(s).catch(() => {});
    syncPhaseAssignmentToFirebase({
      studentId: s.id,
      studentName: s.name,
      phase: s.phase || 1,
      assignedPerson: s.phaseAssignedPerson || 'Keval',
      assignedAt: s.phaseAssignedAt || s.enrollmentDate,
      updatedAt: new Date().toISOString(),
      updatedBy: s.phaseUpdatedBy || 'system_import',
    }).catch(() => {});
  });
  newInvoices.forEach(inv => syncInvoiceToFirebase(inv).catch(() => {}));
  newReceipts.forEach(rec => syncReceiptToFirebase(rec).catch(() => {}));

  return { addedCount: newStudents.length, students: updatedStudents };
}

// ----------------- Invoices -----------------
export function getInvoices(): Invoice[] {
  if (typeof window === 'undefined') return INITIAL_INVOICES;
  const raw = localStorage.getItem(STORAGE_KEYS.INVOICES);
  if (!raw) {
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(INITIAL_INVOICES));
    return INITIAL_INVOICES;
  }
  try {
    let invoices: Invoice[] = JSON.parse(raw);
    const hasLegacyCourse = invoices.some(i => i.courseName === 'Autonomous AI Agents & Workflows' || i.courseDuration.toLowerCase().includes('6 week'));
    if (hasLegacyCourse) {
      invoices = invoices.map(i => {
        if (i.courseName === 'Autonomous AI Agents & Workflows' || i.courseDuration.toLowerCase().includes('6 week')) {
          return {
            ...i,
            courseName: 'Practical AI Foundation Course',
            courseDuration: '1 Month',
            courseFee: 5000,
            totalPayable: 5000,
            remainingBalance: Math.max(0, 5000 - i.amountPaid),
          };
        }
        return i;
      });
      localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
    }
    return invoices;
  } catch {
    return INITIAL_INVOICES;
  }
}

export function getNextInvoiceNumber(): string {
  const invoices = getInvoices();
  const year = new Date().getFullYear();
  let maxNum = 0;
  invoices.forEach(inv => {
    const match = inv.invoiceNumber.match(/COR-INV-(\d{4})-(\d{4})/);
    if (match) {
      const num = parseInt(match[2], 10);
      if (num > maxNum) maxNum = num;
    }
  });
  return `COR-INV-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function saveInvoice(invoice: Invoice): Invoice {
  const invoices = getInvoices();
  const index = invoices.findIndex(i => i.invoiceNumber === invoice.invoiceNumber);
  if (index >= 0) {
    invoices[index] = invoice;
  } else {
    invoices.unshift(invoice);
  }
  localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));

  // Sync back to student records if matched
  const students = getStudents();
  const stuIndex = students.findIndex(s => s.id === invoice.studentId);
  if (stuIndex >= 0) {
    const stu = students[stuIndex];
    stu.totalPaid = invoice.amountPaid;
    stu.agreedFee = invoice.totalPayable;
    stu.paymentStatus = invoice.paymentStatus;
    saveStudent(stu);
  }

  emitChange();
  syncInvoiceToFirebase(invoice).catch(() => {});
  return invoice;
}

export function deleteInvoice(invoiceNumber: string) {
  const invoices = getInvoices().filter(i => i.invoiceNumber !== invoiceNumber);
  localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
  emitChange();
  deleteInvoiceFromFirebase(invoiceNumber).catch(() => {});
}

// ----------------- Receipts -----------------
export function getReceipts(): PaymentReceipt[] {
  if (typeof window === 'undefined') return INITIAL_RECEIPTS;
  const raw = localStorage.getItem(STORAGE_KEYS.RECEIPTS);
  if (!raw) {
    localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(INITIAL_RECEIPTS));
    return INITIAL_RECEIPTS;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return INITIAL_RECEIPTS;
  }
}

export function getNextReceiptNumber(): string {
  const receipts = getReceipts();
  const year = new Date().getFullYear();
  let maxNum = 0;
  receipts.forEach(rec => {
    const match = rec.receiptNumber.match(/COR-REC-(\d{4})-(\d{4})/);
    if (match) {
      const num = parseInt(match[2], 10);
      if (num > maxNum) maxNum = num;
    }
  });
  return `COR-REC-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function saveReceipt(receipt: PaymentReceipt): PaymentReceipt {
  const receipts = getReceipts();
  receipts.unshift(receipt);
  localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(receipts));
  emitChange();
  syncReceiptToFirebase(receipt).catch(() => {});
  return receipt;
}

export function deleteReceipt(receiptNumber: string) {
  const receipts = getReceipts().filter(r => r.receiptNumber !== receiptNumber);
  localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(receipts));
  emitChange();
  deleteReceiptFromFirebase(receiptNumber).catch(() => {});
}

// ----------------- Payment Recording Logic -----------------
export function recordPayment(params: {
  invoiceNumber: string;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionRef?: string;
  notes?: string;
}): { invoice: Invoice; receipt: PaymentReceipt } {
  const invoices = getInvoices();
  const invIndex = invoices.findIndex(i => i.invoiceNumber === params.invoiceNumber);
  if (invIndex === -1) {
    throw new Error(`Invoice ${params.invoiceNumber} not found.`);
  }

  const invoice = { ...invoices[invIndex] };
  const newAmountPaid = invoice.amountPaid + params.amount;
  const newRemainingBalance = Math.max(0, invoice.totalPayable - newAmountPaid);

  let newStatus: PaymentStatus = 'partially_paid';
  if (newRemainingBalance === 0) {
    newStatus = 'paid';
  } else if (newAmountPaid === 0) {
    newStatus = 'unpaid';
  }

  invoice.amountPaid = newAmountPaid;
  invoice.remainingBalance = newRemainingBalance;
  invoice.paymentStatus = newStatus;
  invoice.paymentMethod = params.paymentMethod;

  invoices[invIndex] = invoice;
  localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(invoices));
  syncInvoiceToFirebase(invoice).catch(() => {});

  // Update corresponding student
  const students = getStudents();
  const studentIndex = students.findIndex(s => s.id === invoice.studentId);
  if (studentIndex >= 0) {
    students[studentIndex].totalPaid = newAmountPaid;
    students[studentIndex].paymentStatus = newStatus;
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
    syncStudentToFirebase(students[studentIndex]).catch(() => {});
  }

  // Create payment receipt
  const receiptNumber = getNextReceiptNumber();
  const paymentDate = new Date().toISOString().split('T')[0];
  const receipt: PaymentReceipt = {
    receiptNumber,
    invoiceNumber: invoice.invoiceNumber,
    studentId: invoice.studentId,
    studentName: invoice.studentName,
    paymentDate,
    amountReceived: params.amount,
    paymentMethod: params.paymentMethod,
    remainingBalanceAfter: newRemainingBalance,
    transactionRef: params.transactionRef,
    notes: params.notes,
    createdAt: new Date().toISOString(),
  };

  saveReceipt(receipt);
  emitChange();

  return { invoice, receipt };
}

// ----------------- Admin PIN & Authentication -----------------
const SESSION_AUTH_KEY = 'cortexx_admin_unlocked_session_v1';

export function getAdminPin(): string {
  if (typeof window === 'undefined') return '2026';
  return localStorage.getItem(STORAGE_KEYS.ADMIN_PIN) || '2026';
}

export function setAdminPin(newPin: string): boolean {
  if (!newPin || newPin.length < 4) return false;
  localStorage.setItem(STORAGE_KEYS.ADMIN_PIN, newPin);
  return true;
}

export function isAdminAuthenticated(): boolean {
  if (typeof window === 'undefined') return false;
  return sessionStorage.getItem(SESSION_AUTH_KEY) === 'true';
}

export function setAdminAuthenticated(auth: boolean): void {
  if (typeof window === 'undefined') return;
  if (auth) {
    sessionStorage.setItem(SESSION_AUTH_KEY, 'true');
  } else {
    sessionStorage.removeItem(SESSION_AUTH_KEY);
  }
  emitChange();
}

export function verifyAdminPin(enteredPin: string): boolean {
  const currentPin = getAdminPin();
  return enteredPin === currentPin;
}

// ----------------- Backup & Restore -----------------
export function exportDataJson(): string {
  const data = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    courses: getCourses(),
    students: getStudents(),
    invoices: getInvoices(),
    receipts: getReceipts(),
    certificates: getCertificates(),
  };
  return JSON.stringify(data, null, 2);
}

export function importDataJson(jsonStr: string): { success: boolean; message: string } {
  try {
    const data = JSON.parse(jsonStr);
    if (!data.courses || !data.students || !data.invoices) {
      return { success: false, message: 'Invalid backup file: Missing key records.' };
    }
    localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(data.courses));
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(data.students));
    localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(data.invoices));
    if (data.receipts) {
      localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(data.receipts));
    }
    if (data.certificates) {
      localStorage.setItem(STORAGE_KEYS.CERTIFICATES, JSON.stringify(data.certificates));
    }
    emitChange();
    pushAllLocalDataToFirebase().catch(() => {});
    return { success: true, message: 'Database successfully restored from backup and synced to cloud.' };
  } catch (err: any) {
    return { success: false, message: `Import error: ${err.message || 'Malformed JSON'}` };
  }
}

export function resetToDefaults() {
  localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(INITIAL_COURSES));
  localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(INITIAL_STUDENTS));
  localStorage.setItem(STORAGE_KEYS.INVOICES, JSON.stringify(INITIAL_INVOICES));
  localStorage.setItem(STORAGE_KEYS.RECEIPTS, JSON.stringify(INITIAL_RECEIPTS));
  localStorage.setItem(STORAGE_KEYS.ADMIN_PIN, '2026');
  setAdminAuthenticated(false);
  emitChange();
}

// ----------------- Phase Management System -----------------

export function getPhasePerson(phase: PhaseNumber): PhasePerson {
  switch (phase) {
    case 2:
      return 'Hiren';
    case 3:
      return 'Shweta';
    case 1:
    default:
      return 'Keval';
  }
}

export function getPhaseForStudent(student: Student): {
  phase: PhaseNumber;
  assignedPerson: PhasePerson;
  assignedAt: string;
} {
  if (student.phase === 2) {
    return {
      phase: 2,
      assignedPerson: 'Hiren',
      assignedAt: student.phaseAssignedAt || student.enrollmentDate || student.createdAt || new Date().toISOString().split('T')[0],
    };
  }
  if (student.phase === 3) {
    return {
      phase: 3,
      assignedPerson: 'Shweta',
      assignedAt: student.phaseAssignedAt || student.enrollmentDate || student.createdAt || new Date().toISOString().split('T')[0],
    };
  }
  // Default to Phase 1 (Keval) for all new, unassigned, or legacy students
  return {
    phase: 1,
    assignedPerson: 'Keval',
    assignedAt: student.phaseAssignedAt || student.enrollmentDate || student.createdAt || new Date().toISOString().split('T')[0],
  };
}

export function getPhaseAuditLogs(): PhaseAuditLog[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(STORAGE_KEYS.PHASE_AUDIT_LOGS);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export async function savePhaseAssignments(
  items: { studentId: string; phase: PhaseNumber }[],
  operator = 'Kevalmistry36@gmail.com'
): Promise<{ success: boolean; count: number; error?: string }> {
  if (!items || items.length === 0) {
    return { success: true, count: 0 };
  }

  try {
    const students = getStudents();
    const now = new Date().toISOString();
    const formattedDate = now.split('T')[0];
    const assignments: PhaseAssignment[] = [];
    const newLogs: PhaseAuditLog[] = [];
    const existingLogs = getPhaseAuditLogs();

    let updatedCount = 0;

    for (const item of items) {
      const idx = students.findIndex(s => s.id === item.studentId);
      if (idx >= 0) {
        const student = students[idx];
        const prevPhaseInfo = getPhaseForStudent(student);
        const person = getPhasePerson(item.phase);

        // Update student record exclusively
        students[idx] = {
          ...student,
          phase: item.phase,
          phaseAssignedPerson: person,
          phaseAssignedAt: student.phase === item.phase && student.phaseAssignedAt ? student.phaseAssignedAt : formattedDate,
          phaseUpdatedAt: now,
          phaseUpdatedBy: operator,
        };

        assignments.push({
          studentId: student.id,
          studentName: student.name,
          phase: item.phase,
          assignedPerson: person,
          assignedAt: students[idx].phaseAssignedAt || formattedDate,
          updatedAt: now,
          updatedBy: operator,
        });

        // Record audit entry
        if (prevPhaseInfo.phase !== item.phase) {
          newLogs.push({
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            studentId: student.id,
            studentName: student.name,
            previousPhase: prevPhaseInfo.phase,
            newPhase: item.phase,
            changedBy: operator,
            timestamp: now,
            note: `Transferred from Phase ${prevPhaseInfo.phase} (${prevPhaseInfo.assignedPerson}) to Phase ${item.phase} (${person})`,
          });
        }

        updatedCount++;
      }
    }

    // 1. Commit to LocalStorage immediately
    localStorage.setItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
    if (newLogs.length > 0) {
      const mergedLogs = [...newLogs, ...existingLogs].slice(0, 200); // keep last 200 logs
      localStorage.setItem(STORAGE_KEYS.PHASE_AUDIT_LOGS, JSON.stringify(mergedLogs));
    }

    // 2. Notify entire UI across tabs and components
    emitChange();

    // 3. Commit atomic transaction to Firestore (both phase_assignments and students collections)
    try {
      await batchSavePhaseAssignmentsToFirebase(assignments, newLogs);
    } catch (firebaseErr) {
      console.warn('Firebase phase sync note (cached locally):', firebaseErr);
    }

    return { success: true, count: updatedCount };
  } catch (err: any) {
    console.error('Failed to save phase assignments:', err);
    return { success: false, count: 0, error: err?.message || 'Database error occurred while transferring students.' };
  }
}


