import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Student, Course, PaymentStatus, PaymentMethod, Invoice, PhaseNumber, PhasePerson } from '../types';
import { getNextStudentId, getNextEnrollmentId, saveStudent, deleteStudent, updateStudentFeeStatus, getInvoices, getNextInvoiceNumber, saveInvoice } from '../services/storage';
import { Search, Plus, User, Users, Phone, Mail, BookOpen, Trash2, Edit3, Receipt, IndianRupee, ArrowUpDown, FileSpreadsheet, CheckCircle2, RotateCcw, X, AlertTriangle, Download, FileDown, ShieldCheck, Check, Calendar, Clock, LayoutGrid, LayoutList } from 'lucide-react';
import { BulkStudentImportModal } from './BulkStudentImportModal';
import { downloadInvoiceAsPdf } from '../utils/pdfExport';
import * as XLSX from 'xlsx';

interface StudentsViewProps {
  students: Student[];
  courses: Course[];
  onGenerateInvoiceForStudent: (student: Student) => void;
  onRecordPaymentForStudent: (student: Student) => void;
  isAddModalOpen?: boolean;
  onCloseAddModal?: () => void;
  theme?: 'light' | 'dark';
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  students,
  courses,
  onGenerateInvoiceForStudent,
  onRecordPaymentForStudent,
  isAddModalOpen = false,
  onCloseAddModal,
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [viewMode, setViewMode] = useState<'table' | 'card'>(() => {
    try {
      const saved = localStorage.getItem('student_view_mode');
      if (saved === 'card' || saved === 'table') return saved;
    } catch {
      // ignore
    }
    return 'table';
  });
  const [showModal, setShowModal] = useState(isAddModalOpen);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);
  const [deleteFinancials, setDeleteFinancials] = useState<boolean>(true);
  const [deleteNotification, setDeleteNotification] = useState<string | null>(null);
  const [lastDeletedStudent, setLastDeletedStudent] = useState<Student | null>(null);

  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formCourseId, setFormCourseId] = useState(courses[0]?.id || '');
  const [formEnrollmentDate, setFormEnrollmentDate] = useState(new Date().toISOString().split('T')[0]);
  const [formFeeStatus, setFormFeeStatus] = useState<PaymentStatus>('unpaid');
  const [formAmountPaid, setFormAmountPaid] = useState<number>(0);
  const [formPaymentMethod, setFormPaymentMethod] = useState<PaymentMethod>('UPI');
  const [formNotes, setFormNotes] = useState('');
  const [formPhase, setFormPhase] = useState<PhaseNumber>(1);
  const [formError, setFormError] = useState('');
  const modalScrollRef = React.useRef<HTMLDivElement | null>(null);

  // Sync external add modal prop
  useEffect(() => {
    if (isAddModalOpen) {
      openAddModal();
    }
  }, [isAddModalOpen]);

  // Lock background page scroll while modal is open so mobile touch scrolling stays inside the modal
  useEffect(() => {
    if (!showModal && !studentToDelete) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [showModal, studentToDelete]);

  const selectedCourse = courses.find(c => c.id === formCourseId) || courses[0];
  const courseFee = selectedCourse?.fee || 6000;

  const openAddModal = () => {
    setEditingStudent(null);
    setFormName('');
    setFormPhone('');
    setFormEmail('');
    setFormCourseId(courses[0]?.id || '');
    setFormEnrollmentDate(new Date().toISOString().split('T')[0]);
    setFormFeeStatus('unpaid');
    setFormAmountPaid(0);
    setFormPaymentMethod('UPI');
    setFormNotes('');
    setFormPhase(1);
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (student: Student) => {
    setEditingStudent(student);
    setFormName(student.name);
    setFormPhone(student.phone);
    setFormEmail(student.email);
    setFormCourseId(student.enrolledCourseId);
    setFormEnrollmentDate(student.enrollmentDate);
    setFormFeeStatus(student.paymentStatus);
    setFormAmountPaid(student.totalPaid);
    setFormNotes(student.notes || '');
    setFormPhase(student.phase || 1);
    setFormError('');
    setShowModal(true);
  };

  const handleFormFeeStatusChange = (newStatus: PaymentStatus) => {
    setFormFeeStatus(newStatus);
    if (newStatus === 'paid') {
      setFormAmountPaid(courseFee);
    } else if (newStatus === 'unpaid') {
      setFormAmountPaid(0);
    }
  };

  const handleFormAmountPaidChange = (amount: number) => {
    setFormAmountPaid(amount);
    if (amount >= courseFee && courseFee > 0) {
      setFormFeeStatus('paid');
    } else if (amount <= 0) {
      setFormFeeStatus('unpaid');
    } else {
      setFormFeeStatus('partially_paid');
    }
  };

  const handleTableFeeStatusChange = (student: Student, newStatus: PaymentStatus) => {
    updateStudentFeeStatus(student.id, newStatus);
    const fee = student.agreedFee || 5000;
    if (newStatus === 'paid') {
      setDeleteNotification(`Fee status for "${student.name}" updated to Paid (₹${fee.toLocaleString('en-IN')}). Dashboard Fees Received updated.`);
    } else if (newStatus === 'unpaid') {
      setDeleteNotification(`Fee status for "${student.name}" marked as Unpaid (₹0). Fees Received updated.`);
    } else {
      setDeleteNotification(`Fee status for "${student.name}" updated to Partial.`);
    }
    setTimeout(() => setDeleteNotification(null), 5000);
  };

  const handleDownloadStudentInvoicePdf = (student: Student) => {
    const allInvoices = getInvoices();
    let inv = allInvoices.find(
      i => i.studentId === student.id || i.enrollmentId === student.enrollmentId || i.studentName.toLowerCase() === student.name.toLowerCase()
    );

    if (!inv) {
      const course = courses.find(c => c.id === student.enrolledCourseId) || courses[0];
      const fee = student.agreedFee || course?.fee || 6000;
      const paid = student.totalPaid || 0;
      const balance = Math.max(0, fee - paid);
      
      inv = {
        invoiceNumber: getNextInvoiceNumber(),
        invoiceDate: student.enrollmentDate || new Date().toISOString().split('T')[0],
        studentId: student.id,
        studentName: student.name,
        studentPhone: student.phone,
        studentEmail: student.email,
        enrollmentId: student.enrollmentId,
        courseName: student.enrolledCourseName || course?.name || 'Practical AI Course',
        courseDuration: course?.duration || '1 Month Practical',
        courseFee: fee,
        discount: 0,
        totalPayable: fee,
        amountPaid: paid,
        remainingBalance: balance,
        paymentMethod: student.paymentMethod || 'UPI',
        paymentStatus: student.paymentStatus || 'unpaid',
        notes: 'Official Tax Invoice record for Cortexx AI Student Admission',
        createdAt: new Date().toISOString(),
      };
      saveInvoice(inv);
    }

    downloadInvoiceAsPdf(inv);
    setDeleteNotification(`Downloaded Tax Invoice "${inv.invoiceNumber}" for ${student.name} as PDF!`);
    setTimeout(() => setDeleteNotification(null), 5000);
  };

  const handleExportStudentsExcel = () => {
    if (students.length === 0) {
      setDeleteNotification('No student records to export.');
      setTimeout(() => setDeleteNotification(null), 3000);
      return;
    }
    const rows = students.map((s, index) => {
      const course = courses.find(c => c.id === s.enrolledCourseId);
      const totalFee = s.agreedFee || course?.fee || 6000;
      const paid = s.totalPaid || 0;
      const balance = Math.max(0, totalFee - paid);
      return {
        'S.No': index + 1,
        'Student ID': s.id,
        'Enrollment ID': s.enrollmentId,
        'Full Name': s.name,
        'Phone Number': `+91 ${s.phone}`,
        'Email Address': s.email,
        'Enrolled Course': s.enrolledCourseName,
        'Admission Date': s.enrollmentDate,
        'Fee Status': s.paymentStatus.toUpperCase(),
        'Agreed Total Fee (INR)': totalFee,
        'Amount Paid (INR)': paid,
        'Balance Due (INR)': balance,
        'Payment Method': s.paymentMethod || 'UPI',
        'Notes': s.notes || '',
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
    XLSX.writeFile(workbook, `Cortexx_Admissions_${new Date().toISOString().split('T')[0]}.xlsx`);
    setDeleteNotification(`Exported ${students.length} student records to Excel (.xlsx) successfully!`);
    setTimeout(() => setDeleteNotification(null), 4000);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    if (onCloseAddModal) onCloseAddModal();
  };

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formName.trim()) {
      setFormError('Please enter the student’s full name.');
      return;
    }

    const cleanPhone = formPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setFormError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (!formEmail.trim() || !formEmail.includes('@')) {
      setFormError('Please enter a valid email address.');
      return;
    }

    const course = courses.find(c => c.id === formCourseId) || courses[0];
    const totalFee = course?.fee || 6000;
    const paid = Number(formAmountPaid) || 0;

    let paymentStatus: PaymentStatus = formFeeStatus;
    if (paid >= totalFee && totalFee > 0) {
      paymentStatus = 'paid';
    } else if (paid === 0) {
      paymentStatus = 'unpaid';
    } else if (paid > 0 && paid < totalFee) {
      paymentStatus = 'partially_paid';
    }

    const person: PhasePerson = formPhase === 2 ? 'Hiren' : formPhase === 3 ? 'Shweta' : 'Keval';
    const now = new Date().toISOString();
    const formattedDate = now.split('T')[0];

    if (editingStudent) {
      const updated: Student = {
        ...editingStudent,
        name: formName.trim(),
        phone: cleanPhone,
        email: formEmail.trim().toLowerCase(),
        enrolledCourseId: course.id,
        enrolledCourseName: course.name,
        enrollmentDate: formEnrollmentDate,
        agreedFee: totalFee,
        totalPaid: paid,
        paymentStatus,
        notes: formNotes.trim(),
        phase: formPhase,
        phaseAssignedPerson: person,
        phaseAssignedAt: editingStudent.phase === formPhase && editingStudent.phaseAssignedAt ? editingStudent.phaseAssignedAt : formattedDate,
        phaseUpdatedAt: now,
        phaseUpdatedBy: 'Kevalmistry36@gmail.com',
      };
      saveStudent(updated);
      setDeleteNotification(`Student "${updated.name}" updated successfully (Phase ${formPhase} — ${person}).`);
    } else {
      const newStudent: Student = {
        id: getNextStudentId(),
        name: formName.trim(),
        phone: cleanPhone,
        email: formEmail.trim().toLowerCase(),
        enrolledCourseId: course.id,
        enrolledCourseName: course.name,
        enrollmentId: getNextEnrollmentId(),
        enrollmentDate: formEnrollmentDate,
        agreedFee: totalFee,
        totalPaid: paid,
        paymentStatus,
        notes: formNotes.trim(),
        createdAt: new Date().toISOString(),
        phase: formPhase,
        phaseAssignedPerson: person,
        phaseAssignedAt: formattedDate,
        phaseUpdatedAt: now,
        phaseUpdatedBy: 'Kevalmistry36@gmail.com',
      };
      saveStudent(newStudent);
      setDeleteNotification(`Student "${newStudent.name}" admitted successfully! Assigned to Phase ${formPhase} (${person}). Status: ${paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}.`);
    }
    setTimeout(() => setDeleteNotification(null), 6000);

    handleCloseModal();
  };

  const handleInitiateDelete = (student: Student) => {
    setStudentToDelete(student);
    setDeleteFinancials(true);
  };

  const handleConfirmDelete = () => {
    if (!studentToDelete) return;
    const name = studentToDelete.name;
    const id = studentToDelete.id;
    setLastDeletedStudent(studentToDelete);
    deleteStudent(studentToDelete.id, deleteFinancials);
    setStudentToDelete(null);
    setDeleteNotification(`Student "${name}" (${id}) removed from admissions.`);
    setTimeout(() => {
      setDeleteNotification(null);
    }, 7000);
  };

  const handleUndoDelete = () => {
    if (!lastDeletedStudent) return;
    saveStudent(lastDeletedStudent);
    setDeleteNotification(`Restored student "${lastDeletedStudent.name}" (${lastDeletedStudent.id}).`);
    setLastDeletedStudent(null);
    setTimeout(() => setDeleteNotification(null), 4000);
  };

  // Filter students
  const filteredStudents = students.filter(student => {
    const matchesSearch =
      student.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.phone.includes(searchQuery) ||
      student.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.enrolledCourseName.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'all' || student.paymentStatus === statusFilter;

    return matchesSearch && matchesStatus;
  });

  // Shared card classes - Olive & Beige palette with proper responsive typography
  const kpiCardClass = isLight
    ? 'dashboard-kpi-card bg-[#FFFFFF] border-2 border-[#CBD5E1] border-t-4 border-t-[#2563EB] shadow-md hover:border-[#2563EB] text-[#0F172A] rounded-xl p-4 sm:p-5 transition-all relative overflow-hidden flex flex-col justify-between'
    : 'dashboard-kpi-card bg-[#111827]/90 border border-[#1E293B] border-t-4 border-t-[#2563EB] hover:border-[#2563EB]/70 text-neutral-100 rounded-xl p-4 sm:p-5 transition-all relative overflow-hidden flex flex-col justify-between';

  const kpiTitleClass = isLight
    ? 'text-[11px] sm:text-xs font-black tracking-wider uppercase text-[#0F172A] font-sans truncate'
    : 'text-[11px] sm:text-xs font-bold tracking-wider uppercase text-neutral-200 font-sans truncate';

  const kpiNumberClass = isLight
    ? 'text-2xl sm:text-3xl xl:text-4xl font-black font-sans tabular-nums text-[#020617] tracking-tight'
    : 'text-2xl sm:text-3xl xl:text-4xl font-black font-sans tabular-nums text-white tracking-tight';

  const kpiSubtextClass = isLight
    ? 'mt-2.5 sm:mt-3 text-[11px] sm:text-xs text-[#0F172A] font-extrabold font-sans'
    : 'mt-2.5 sm:mt-3 text-[11px] sm:text-xs text-neutral-300 font-semibold font-sans';

  const kpiBadgeClass =
    'kpi-orange-badge text-[10px] sm:text-[11px] uppercase font-black tracking-wider px-2 sm:px-2.5 py-0.5 rounded-md bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA] border border-[#2563EB]/30 font-sans shrink-0';

  const kpiIconBoxClass =
    'w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/35 flex items-center justify-center text-[#2563EB] dark:text-[#60A5FA] shadow-sm shrink-0';

  const paidCount = students.filter(s => s.paymentStatus === 'paid').length;
  const partialCount = students.filter(s => s.paymentStatus === 'partially_paid').length;
  const unpaidCount = students.filter(s => s.paymentStatus === 'unpaid').length;
  const totalRevenue = students.reduce((sum, s) => sum + (s.totalPaid || 0), 0);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header & Primary Action - Matches Dashboard Command Center */}
      <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b ${isLight ? 'border-[#CBD5E1]' : 'border-neutral-800/80'}`}>
        <div>
          <h1 className={`text-2xl lg:text-3xl font-extrabold tracking-tight ${isLight ? 'text-[#020617]' : 'text-neutral-100'}`}>
            Student Admissions
          </h1>
          <p className={`text-sm mt-1 ${isLight ? 'text-[#0F172A] font-semibold' : 'text-neutral-400'}`}>
            Cortexx AI Institute · <span className="text-[#2563EB] font-bold">Registrations, Enrollment IDs & Fee Ledgers</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={handleExportStudentsExcel}
            className={`flex items-center justify-center gap-2 px-3.5 py-2 font-bold rounded-xl border shadow-sm transition-colors shrink-0 text-sm cursor-pointer ${
              isLight
                ? 'bg-[#FFFFFF] hover:bg-[#F1F5F9] text-[#0F172A] border-[#CBD5E1] hover:border-[#2563EB]'
                : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border-neutral-700/80'
            }`}
            title="Export all student records to Excel (.xlsx)"
          >
            <FileDown className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>Export Excel</span>
          </button>

          <button
            onClick={() => setIsBulkImportOpen(true)}
            className={`flex items-center justify-center gap-2 px-3.5 py-2 font-bold rounded-xl border shadow-sm transition-colors shrink-0 text-sm cursor-pointer ${
              isLight
                ? 'bg-[#FFFFFF] hover:bg-[#F1F5F9] text-[#0F172A] border-[#CBD5E1] hover:border-[#2563EB]'
                : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border-neutral-700/80'
            }`}
            title="Import multiple students from Excel (.xlsx, .xls) or Google Sheets"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
            <span>Import Excel</span>
          </button>

          <button
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] font-black rounded-xl shadow-md transition-colors shrink-0 text-sm cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#FFFFFF]" />
            <span>New Admission</span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {importSuccessMsg && (
        <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-sm flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-medium">{importSuccessMsg}</span>
          </div>
          <button
            onClick={() => setImportSuccessMsg(null)}
            className="text-neutral-400 hover:text-neutral-200 text-xs px-2 py-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Delete Notification with Undo */}
      {deleteNotification && (
        <div className="p-3.5 bg-neutral-900 border border-rose-500/30 rounded-xl text-neutral-200 text-sm flex items-center justify-between shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="font-medium text-neutral-200">{deleteNotification}</span>
          </div>
          <div className="flex items-center gap-2">
            {lastDeletedStudent && (
              <button
                onClick={handleUndoDelete}
                className="flex items-center gap-1.5 px-3 py-1 text-xs font-black text-[#2563EB] dark:text-[#60A5FA] hover:text-[#1D4ED8] dark:hover:text-[#93C5FD] bg-[#2563EB]/15 hover:bg-[#2563EB]/25 border border-[#2563EB]/35 rounded-lg transition-all duration-150 cursor-pointer shadow-2xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
            )}
            <button
              onClick={() => setDeleteNotification(null)}
              className="text-neutral-400 hover:text-neutral-200 text-xs px-2 py-1"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* 5 KPI Metric Cards - Properly arranged typography, responsive numbers, zero overflow */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
        {/* KPI 1: Total Enrolled */}
        <div className={kpiCardClass}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="kpi-emoji text-lg select-none shrink-0" role="img" aria-label="Total Enrolled">🎓</span>
              <span className={kpiTitleClass}>Total Enrolled</span>
            </div>
            <div className={kpiIconBoxClass}>
              <Users className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className={kpiNumberClass}>{students.length}</span>
            <span className={kpiBadgeClass}>Enrolled</span>
          </div>
          <div className={kpiSubtextClass}>
            <span>Active Academic Roster</span>
          </div>
        </div>

        {/* KPI 2: Paid Fees */}
        <div className={kpiCardClass}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="kpi-emoji text-lg select-none shrink-0" role="img" aria-label="Paid Fees">✅</span>
              <span className={kpiTitleClass}>Paid Fees</span>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-sm shrink-0">
              <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className={kpiNumberClass}>{paidCount}</span>
            <span className="text-[10px] sm:text-[11px] uppercase font-black tracking-wider px-2 sm:px-2.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 shrink-0">100% Cleared</span>
          </div>
          <div className={kpiSubtextClass}>
            <span className="text-emerald-700 dark:text-emerald-400 font-bold">Full Fees Cleared</span>
          </div>
        </div>

        {/* KPI 3: Partial Payments */}
        <div className={kpiCardClass}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="kpi-emoji text-lg select-none shrink-0" role="img" aria-label="Partial Payments">⏳</span>
              <span className={kpiTitleClass}>Partial Payments</span>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-sm shrink-0">
              <Clock className="w-4 h-4 stroke-[2.5]" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className={kpiNumberClass}>{partialCount}</span>
            <span className="text-[10px] sm:text-[11px] uppercase font-black tracking-wider px-2 sm:px-2.5 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 shrink-0">Installments</span>
          </div>
          <div className={kpiSubtextClass}>
            <span className="text-amber-700 dark:text-amber-400 font-bold">Installments Active</span>
          </div>
        </div>

        {/* KPI 4: Pending Fees */}
        <div className={kpiCardClass}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="kpi-emoji text-lg select-none shrink-0" role="img" aria-label="Pending Fees">⚠️</span>
              <span className={kpiTitleClass}>Pending Fees</span>
            </div>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-600 dark:text-rose-400 shadow-sm shrink-0">
              <AlertTriangle className="w-4 h-4 stroke-[2.5]" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className={kpiNumberClass}>{unpaidCount}</span>
            <span className="text-[10px] sm:text-[11px] uppercase font-black tracking-wider px-2 sm:px-2.5 py-0.5 rounded-md bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40 shrink-0">Pending</span>
          </div>
          <div className={kpiSubtextClass}>
            <span className="text-rose-700 dark:text-rose-400 font-bold">Awaiting First Payment</span>
          </div>
        </div>

        {/* KPI 5: Total Collection */}
        <div className={kpiCardClass}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="kpi-emoji text-lg select-none shrink-0" role="img" aria-label="Total Collection">💰</span>
              <span className={kpiTitleClass}>Total Collection</span>
            </div>
            <div className={kpiIconBoxClass}>
              <IndianRupee className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-1.5 flex-wrap">
            <span className={kpiNumberClass}>
              ₹{totalRevenue.toLocaleString('en-IN')}
            </span>
            <span className={kpiBadgeClass}>Collected</span>
          </div>
          <div className={kpiSubtextClass}>
            <span className={isLight ? 'text-emerald-700 font-bold' : 'text-emerald-400 font-bold'}>Total Admissions Paid</span>
          </div>
        </div>
      </div>

      {/* Filter, View Switcher and Search Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by student name, phone (+91), email, or Student ID..."
            className={`w-full pl-10 pr-4 py-2.5 rounded-xl text-sm placeholder-neutral-500 focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]/30 transition-all border ${
              isLight
                ? 'bg-white border-neutral-300 text-black font-semibold shadow-sm'
                : 'bg-neutral-900 border-neutral-800 text-neutral-200'
            }`}
          />
        </div>

        {/* Right Controls: View Switcher (Table / Card) and Status Filter */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Mode Toggle: Table View and Card View Tabs */}
          <div className={`flex items-center gap-1 p-1 rounded-xl border shrink-0 ${
            isLight ? 'bg-[#FFFFFF] border-[#CBD5E1] shadow-2xs' : 'bg-[#111827] border-[#1E293B]'
          }`}>
            <button
              type="button"
              onClick={() => {
                setViewMode('table');
                try { localStorage.setItem('student_view_mode', 'table'); } catch {}
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-black rounded-lg transition-all duration-150 cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[#2563EB] text-[#FFFFFF] shadow-sm border border-[#1D4ED8]'
                  : isLight
                  ? 'text-[#0F172A] hover:text-[#2563EB] font-bold hover:bg-[#2563EB]/10'
                  : 'text-neutral-400 hover:text-white hover:bg-[#2563EB]/20'
              }`}
              title="Switch to Table View"
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>Table View</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('card');
                try { localStorage.setItem('student_view_mode', 'card'); } catch {}
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-black rounded-lg transition-all duration-150 cursor-pointer ${
                viewMode === 'card'
                  ? 'bg-[#2563EB] text-[#FFFFFF] shadow-sm border border-[#1D4ED8]'
                  : isLight
                  ? 'text-[#0F172A] hover:text-[#2563EB] font-bold hover:bg-[#2563EB]/10'
                  : 'text-neutral-400 hover:text-white hover:bg-[#2563EB]/20'
              }`}
              title="Switch to Card View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Card View</span>
            </button>
          </div>

          {/* Status Filter Segmented Control */}
          <div className={`flex items-center gap-1 p-1 rounded-xl border shrink-0 ${
            isLight ? 'bg-[#FFFFFF] border-[#CBD5E1] shadow-2xs' : 'bg-[#111827] border-[#1E293B]'
          }`}>
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all duration-150 cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-[#2563EB] text-[#FFFFFF] shadow-sm font-black border border-[#1D4ED8]'
                  : isLight ? 'text-[#0F172A] hover:text-[#2563EB] font-bold hover:bg-[#2563EB]/10' : 'text-neutral-400 hover:text-neutral-200 hover:bg-[#2563EB]/15'
              }`}
            >
              All ({students.length})
            </button>
            <button
              onClick={() => setStatusFilter('paid')}
              className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all duration-150 cursor-pointer ${
                statusFilter === 'paid'
                  ? 'bg-emerald-600 text-white shadow-sm font-black border border-emerald-700'
                  : isLight ? 'text-[#0F172A] hover:text-emerald-700 font-bold hover:bg-emerald-500/10' : 'text-neutral-400 hover:text-emerald-400 hover:bg-emerald-500/15'
              }`}
            >
              Paid ({paidCount})
            </button>
            <button
              onClick={() => setStatusFilter('partially_paid')}
              className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all duration-150 cursor-pointer ${
                statusFilter === 'partially_paid'
                  ? 'bg-amber-600 text-white shadow-sm font-black border border-amber-700'
                  : isLight ? 'text-[#0F172A] hover:text-amber-700 font-bold hover:bg-amber-500/10' : 'text-neutral-400 hover:text-amber-400 hover:bg-amber-500/15'
              }`}
            >
              Partial ({partialCount})
            </button>
            <button
              onClick={() => setStatusFilter('unpaid')}
              className={`px-3 py-1.5 text-xs font-black rounded-lg transition-all duration-150 cursor-pointer ${
                statusFilter === 'unpaid'
                  ? 'bg-rose-600 text-white shadow-sm font-black border border-rose-700'
                  : isLight ? 'text-[#0F172A] hover:text-rose-700 font-bold hover:bg-rose-500/10' : 'text-neutral-400 hover:text-rose-400 hover:bg-rose-500/15'
              }`}
            >
              Pending ({unpaidCount})
            </button>
          </div>
        </div>
      </div>

      {/* 1. Students Table View */}
      {viewMode === 'table' && (
        <div className={`border rounded-xl overflow-hidden shadow-sm transition-all ${
          isLight ? 'bg-white border-neutral-200/90 text-neutral-800' : 'bg-neutral-900/60 border-neutral-800 text-neutral-300'
        }`}>
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto max-h-[75vh]">
            <table className="w-full text-left text-sm border-collapse min-w-[720px]">
              <thead className={`text-xs uppercase tracking-wider font-black border-b sticky top-0 z-10 backdrop-blur-md ${
                isLight ? 'bg-[#F1F5F9] text-[#020617] border-[#CBD5E1] shadow-2xs' : 'bg-neutral-900/95 text-neutral-200 font-bold border-neutral-700/80 shadow-2xs'
              }`}>
                <tr>
                  <th className="py-4 px-4 font-black">Student & Contact Details</th>
                  <th className="py-4 px-4 font-black">Course & Admission Date</th>
                  <th className="py-4 px-4 text-center font-black">Fee Status & Mode</th>
                  <th className="py-4 px-4 text-right font-black">Fees Payment Details</th>
                  <th className="py-4 px-4 text-right font-black">Actions</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isLight ? 'divide-neutral-100' : 'divide-neutral-800/80'}`}>
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-neutral-500">
                      <User className="w-8 h-8 mx-auto text-neutral-600 mb-2 opacity-50" />
                      <p className="text-sm font-bold">No students match your criteria.</p>
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map(student => {
                    const course = courses.find(c => c.id === student.enrolledCourseId);
                    const totalFee = student.agreedFee || course?.fee || 6000;
                    const paid = student.totalPaid || 0;
                    const balance = Math.max(0, totalFee - paid);
                    const initials = student.name
                      .trim()
                      .split(/\s+/)
                      .map(n => n[0])
                      .join('')
                      .toUpperCase()
                      .slice(0, 2) || 'ST';

                    return (
                      <tr key={student.id} className="transition-colors hover:bg-neutral-50/40 dark:hover:bg-neutral-800/40">
                        {/* Column 1: Student & Contact Details */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-start gap-3">
                            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center font-bold text-[#2563EB] dark:text-[#60A5FA] text-xs shrink-0 mt-0.5 shadow-sm">
                              {initials}
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              {/* Line 1: Student Name */}
                              <div className={`font-black text-sm tracking-tight truncate ${isLight ? 'text-[#020617]' : 'text-neutral-100'}`}>
                                {student.name}
                              </div>
                              {/* Line 2: Phone Number */}
                              <div className={`flex items-center gap-1.5 text-xs font-mono font-bold ${isLight ? 'text-[#0F172A]' : 'text-neutral-300'}`}>
                                <Phone className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                                <span>+91 {student.phone}</span>
                              </div>
                              {/* Line 3: Mail ID */}
                              <div className={`flex items-center gap-1.5 text-xs font-mono font-medium ${isLight ? 'text-[#334155]' : 'text-neutral-400'}`}>
                                <Mail className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                                <span className="truncate max-w-[190px]" title={student.email}>{student.email}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Column 2: Course & Admission Date */}
                        <td className="py-3.5 px-4">
                          <div className="space-y-0.5">
                            {/* Line 1: Course Name */}
                            <div className={`font-black text-sm tracking-tight ${isLight ? 'text-[#020617]' : 'text-neutral-100'}`}>
                              {student.enrolledCourseName}
                            </div>
                            {/* Line 2: Duration */}
                            <div className={`text-xs flex items-center gap-1.5 font-bold ${isLight ? 'text-[#0F172A]' : 'text-neutral-300'}`}>
                              <BookOpen className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                              <span>{course?.duration || '1 Month Practical'}</span>
                            </div>
                            {/* Line 3: Duration Date / Admission Date */}
                            <div className={`text-xs font-mono flex items-center gap-1.5 font-medium ${isLight ? 'text-[#334155]' : 'text-neutral-400'}`}>
                              <Calendar className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                              <span>{student.enrollmentDate}</span>
                            </div>
                          </div>
                        </td>

                        {/* Column 3: Fee Status & Mode */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex flex-col items-center gap-1">
                            <select
                              value={student.paymentStatus}
                              onChange={e => handleTableFeeStatusChange(student, e.target.value as PaymentStatus)}
                              aria-label={`Fee Status for ${student.name}`}
                              className={`text-xs font-black px-2.5 py-1 rounded-lg border cursor-pointer focus:outline-none transition-all shadow-sm ${
                                student.paymentStatus === 'paid'
                                  ? isLight ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50'
                                  : student.paymentStatus === 'partially_paid'
                                  ? isLight ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                                  : isLight ? 'bg-rose-50 text-rose-800 border-rose-300' : 'bg-rose-500/20 text-rose-400 border-rose-500/50'
                              }`}
                            >
                              <option value="paid" className="bg-[#FFFFFF] text-emerald-800 font-bold">
                                ✓ Paid
                              </option>
                              <option value="unpaid" className="bg-[#FFFFFF] text-rose-800 font-bold">
                                ✕ Unpaid
                              </option>
                              {student.paymentStatus === 'partially_paid' && (
                                <option value="partially_paid" className="bg-[#FFFFFF] text-amber-800 font-bold">
                                  ⏳ Partial
                                </option>
                              )}
                            </select>
                            <span className={`text-[10px] font-mono uppercase font-black ${isLight ? 'text-[#2563EB]' : 'text-neutral-400'}`}>
                              {student.paymentMethod || 'UPI'}
                            </span>
                          </div>
                        </td>

                        {/* Column 4: Fees Payment Details */}
                        <td className="py-3.5 px-4 text-right font-mono text-xs">
                          {/* Total Paid with + sign */}
                          <div className="flex items-center justify-end gap-1.5">
                            <span className={`text-[11px] font-sans font-bold ${isLight ? 'text-[#0F172A]' : 'text-neutral-400'}`}>Paid:</span>
                            <span className={`font-black text-sm tracking-tight ${isLight ? 'text-emerald-700 font-mono' : 'text-emerald-400'}`}>
                              +₹{paid.toLocaleString('en-IN')}
                            </span>
                          </div>

                          {/* Total Due with RED colour indicator */}
                          <div className="mt-1 flex items-center justify-end">
                            {balance > 0 ? (
                              <span className="text-xs font-black text-rose-700 dark:text-rose-400 bg-rose-500/15 px-2 py-0.5 rounded border border-rose-500/40 shadow-sm flex items-center gap-1">
                                <span className="text-[10px] uppercase font-sans font-black">Total Due:</span>
                                <span className="font-black">₹{balance.toLocaleString('en-IN')}</span>
                              </span>
                            ) : (
                              <span className={`text-[11px] font-bold flex items-center gap-1 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
                                <span>Total Due: ₹0</span>
                                <span className="text-[10px] font-black">✓</span>
                              </span>
                            )}
                          </div>

                          {/* Total Fee Reference */}
                          <div className={`text-[10px] mt-0.5 font-bold ${isLight ? 'text-[#334155]' : 'text-neutral-500'}`}>
                            Total: ₹{totalFee.toLocaleString('en-IN')}
                          </div>
                        </td>

                        {/* Column 5: Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleDownloadStudentInvoicePdf(student)}
                              title={`Download Tax Invoice (PDF) for ${student.name}`}
                              className="p-1.5 text-[#2563EB] dark:text-[#60A5FA] hover:text-[#FFFFFF] hover:bg-[#2563EB] bg-[#2563EB]/15 border border-[#2563EB]/30 rounded-lg transition-colors cursor-pointer group flex items-center gap-1"
                            >
                              <Download className="w-4 h-4 group-hover:scale-110 transition-transform" />
                              <span className="text-[10px] font-black">PDF</span>
                            </button>
                            <button
                              onClick={() => onGenerateInvoiceForStudent(student)}
                              title="Generate Invoice in Ledger"
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isLight ? 'text-[#0F172A] hover:text-[#2563EB] hover:bg-[#CBD5E1]' : 'text-neutral-400 hover:text-emerald-400 hover:bg-neutral-800'
                              }`}
                            >
                              <Receipt className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => openEditModal(student)}
                              title="Edit Student Info"
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isLight ? 'text-[#0F172A] hover:text-blue-600 hover:bg-blue-50' : 'text-neutral-400 hover:text-blue-400 hover:bg-neutral-800'
                              }`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleInitiateDelete(student)}
                              title={`Delete ${student.name}'s admission record`}
                              className="p-1.5 text-rose-600 hover:text-white hover:bg-rose-600 bg-rose-500/10 border border-rose-500/30 rounded-lg transition-colors cursor-pointer group"
                            >
                              <Trash2 className="w-4 h-4 group-hover:scale-110 transition-transform" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Students Cards List (Properly Arranged Vertical Fees Status Layout) */}
          <div className={`md:hidden divide-y ${isLight ? 'divide-[#CBD5E1] bg-[#FFFFFF]' : 'divide-neutral-800 bg-neutral-900/40'}`}>
            {filteredStudents.length === 0 ? (
              <div className="p-8 text-center text-neutral-500">
                <User className="w-8 h-8 mx-auto text-neutral-600 mb-2 opacity-50" />
                <p className="text-sm font-bold">No students match your criteria.</p>
              </div>
            ) : (
              filteredStudents.map(student => {
                const course = courses.find(c => c.id === student.enrolledCourseId);
                const totalFee = student.agreedFee || course?.fee || 6000;
                const paid = student.totalPaid || 0;
                const balance = Math.max(0, totalFee - paid);
                const percentPaid = totalFee > 0 ? Math.min(100, Math.round((paid / totalFee) * 100)) : 100;
                const initials = student.name
                  .trim()
                  .split(/\s+/)
                  .map(n => n[0])
                  .join('')
                  .toUpperCase()
                  .slice(0, 2) || 'ST';

                return (
                  <div key={student.id} className={`p-4 space-y-3.5 transition-colors ${isLight ? 'hover:bg-[#F1F5F9]/60 text-[#0F172A]' : 'hover:bg-neutral-900/60 text-neutral-100'}`}>
                    {/* Header: Avatar, Name, IDs */}
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#60A5FA] border-2 border-[#2563EB]/40 flex items-center justify-center font-black text-[#FFFFFF] text-sm shrink-0 shadow-md mt-0.5">
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className={`font-black text-base truncate ${isLight ? 'text-[#020617]' : 'text-neutral-100'}`} title={student.name}>
                          {student.name}
                        </h4>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          {student.id && (
                            <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-md border border-[#2563EB]/30 bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]">
                              ID: {student.id}
                            </span>
                          )}
                          {student.enrollmentId && (
                            <span className={`text-[10px] font-mono font-black px-2 py-0.5 rounded-md border ${isLight ? 'border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]' : 'border-neutral-700 bg-neutral-800 text-neutral-200'}`}>
                              {student.enrollmentId}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Contact Info Box */}
                    <div className={`p-2.5 rounded-xl border space-y-1.5 text-xs ${isLight ? 'bg-[#FFFFFF] border-[#CBD5E1]' : 'bg-neutral-950/60 border-neutral-800'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-mono font-black">
                          <Phone className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                          <span>+91 {student.phone}</span>
                        </div>
                        <a
                          href={`tel:+91${student.phone}`}
                          className="text-[11px] font-black px-2.5 py-0.5 rounded bg-[#2563EB] text-[#FFFFFF] shadow-xs"
                        >
                          Call
                        </a>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono text-[11px] truncate">
                        <Mail className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                        <span className="truncate">{student.email}</span>
                      </div>
                    </div>

                    {/* Course Details Box */}
                    <div className={`p-2.5 rounded-xl border space-y-1 ${isLight ? 'bg-[#F1F5F9]/90 border-[#CBD5E1]' : 'bg-neutral-950/70 border-neutral-800/80'}`}>
                      <div className={`text-xs font-black ${isLight ? 'text-[#020617]' : 'text-neutral-200'}`}>
                        {student.enrolledCourseName}
                      </div>
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#CBD5E1] dark:border-neutral-800/60 font-bold">
                        <span className="flex items-center gap-1">
                          <BookOpen className="w-3 h-3 text-[#2563EB]" />
                          {course?.duration || '1 Month Practical'}
                        </span>
                        <span className="flex items-center gap-1 font-mono">
                          <Calendar className="w-3 h-3 text-[#2563EB]" />
                          {student.enrollmentDate}
                        </span>
                      </div>
                    </div>

                    {/* PROPER VERTICAL FEES STATUS BLOCK */}
                    <div className={`p-3.5 rounded-xl border-2 space-y-2.5 ${
                      isLight
                        ? 'bg-[#FFFFFF] border-[#2563EB]/40 shadow-sm'
                        : 'bg-[#111827]/90 border-[#1E293B]'
                    }`}>
                      {/* Header with Fee Status & Dropdown */}
                      <div className="flex items-center justify-between pb-2 border-b border-[#CBD5E1] dark:border-[#1E293B]">
                        <span className="text-[11px] font-black uppercase tracking-wider font-sans text-[#2563EB] dark:text-[#60A5FA] flex items-center gap-1.5">
                          <IndianRupee className="w-3.5 h-3.5" />
                          <span>Vertical Fee Status</span>
                        </span>
                        <select
                          value={student.paymentStatus}
                          onChange={e => handleTableFeeStatusChange(student, e.target.value as PaymentStatus)}
                          aria-label={`Fee Status for ${student.name}`}
                          className={`text-xs font-black px-2.5 py-1 rounded-lg border-2 cursor-pointer focus:outline-none transition-all shrink-0 shadow-xs ${
                            student.paymentStatus === 'paid'
                              ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/50'
                              : student.paymentStatus === 'partially_paid'
                              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/50'
                              : 'bg-rose-500/20 text-rose-800 dark:text-rose-300 border-rose-500/50'
                          }`}
                        >
                          <option value="paid" className="bg-[#FFFFFF] text-emerald-800 font-bold">✓ Paid</option>
                          <option value="unpaid" className="bg-[#FFFFFF] text-rose-800 font-bold">✕ Unpaid</option>
                          {student.paymentStatus === 'partially_paid' && (
                            <option value="partially_paid" className="bg-[#FFFFFF] text-amber-800 font-bold">⏳ Partial</option>
                          )}
                        </select>
                      </div>

                      {/* Vertical Row 1: Total Course Fee */}
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-bold font-sans ${isLight ? 'text-[#0F172A]' : 'text-neutral-400'}`}>
                          Total Course Fee:
                        </span>
                        <span className={`font-mono font-black text-sm ${isLight ? 'text-[#020617]' : 'text-neutral-100'}`}>
                          ₹{totalFee.toLocaleString('en-IN')}
                        </span>
                      </div>

                      {/* Vertical Row 2: Total Paid */}
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-bold font-sans ${isLight ? 'text-[#0F172A]' : 'text-neutral-400'}`}>
                          Total Paid:
                        </span>
                        <span className="font-mono font-black text-base text-emerald-700 dark:text-emerald-400">
                          +₹{paid.toLocaleString('en-IN')}
                        </span>
                      </div>

                      {/* Vertical Row 3: Remaining Due / Balance */}
                      <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#CBD5E1] dark:border-[#1E293B]">
                        <span className={`font-bold font-sans ${isLight ? 'text-[#0F172A]' : 'text-neutral-400'}`}>
                          Remaining Due / Balance:
                        </span>
                        {balance > 0 ? (
                          <span className="font-mono font-black text-xs text-rose-700 dark:text-rose-300 bg-rose-500/20 border-2 border-rose-400 px-2.5 py-0.5 rounded-lg shadow-xs">
                            ₹{balance.toLocaleString('en-IN')} Due
                          </span>
                        ) : (
                          <span className="font-mono font-black text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/20 border-2 border-emerald-400 px-2.5 py-0.5 rounded-lg shadow-xs">
                            ₹0 ✓ Paid
                          </span>
                        )}
                      </div>

                      {/* Vertical Row 4: Mode & Progress Bar */}
                      <div className="space-y-1 pt-1 border-t border-[#CBD5E1] dark:border-[#1E293B]">
                        <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                          <span className="uppercase px-1.5 py-0.5 rounded bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]">
                            Mode: {student.paymentMethod || 'UPI'}
                          </span>
                          <span className="text-[#2563EB] dark:text-[#60A5FA] font-black">{percentPaid}% Cleared</span>
                        </div>
                        <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-[#CBD5E1]' : 'bg-neutral-800'}`}>
                          <div
                            className="h-full bg-gradient-to-r from-[#2563EB] to-[#60A5FA] rounded-full transition-all duration-300"
                            style={{ width: `${percentPaid}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Actions Bar */}
                    <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[#CBD5E1] dark:border-neutral-800/80 flex-wrap">
                      <button
                        onClick={() => handleDownloadStudentInvoicePdf(student)}
                        className="px-2.5 py-1.5 text-xs font-bold text-[#2563EB] dark:text-[#60A5FA] hover:text-[#FFFFFF] hover:bg-[#2563EB] bg-[#2563EB]/15 border border-[#2563EB]/40 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                        title="Download Tax Invoice PDF"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                      <button
                        onClick={() => onGenerateInvoiceForStudent(student)}
                        className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                          isLight ? 'text-[#0F172A] hover:text-[#2563EB] hover:bg-[#CBD5E1]' : 'text-neutral-400 hover:text-emerald-400 hover:bg-neutral-800'
                        }`}
                        title="Generate Invoice"
                      >
                        <Receipt className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => openEditModal(student)}
                        className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                          isLight ? 'text-[#0F172A] hover:text-blue-600 hover:bg-blue-50' : 'text-neutral-400 hover:text-blue-400 hover:bg-neutral-800'
                        }`}
                        title="Edit Student"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleInitiateDelete(student)}
                        className="p-1.5 text-rose-600 hover:text-white hover:bg-rose-600 bg-rose-500/10 border border-rose-500/30 rounded-lg cursor-pointer transition-colors"
                        title="Delete Student"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 2. Students Card View (High Contrast, Vivid, Zero Black/Grey, All Orange Icons) */}
      {viewMode === 'card' && (
        <div>
          {filteredStudents.length === 0 ? (
            <div className="border-2 border-orange-300 dark:border-orange-500/40 rounded-2xl p-12 text-center bg-orange-500/10 shadow-sm">
              <User className="w-12 h-12 mx-auto text-orange-500 mb-3" />
              <p className="text-base font-black text-orange-700 dark:text-orange-300">No students match your criteria.</p>
              <p className="text-xs text-orange-600 dark:text-orange-400 mt-1 font-bold">Try clearing filters or search query</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredStudents.map(student => {
                const course = courses.find(c => c.id === student.enrolledCourseId);
                const totalFee = student.agreedFee || course?.fee || 6000;
                const paid = student.totalPaid || 0;
                const balance = Math.max(0, totalFee - paid);
                const percentPaid = totalFee > 0 ? Math.min(100, Math.round((paid / totalFee) * 100)) : 100;
                const initials = student.name
                  .trim()
                  .split(/\s+/)
                  .map(n => n[0])
                  .join('')
                  .toUpperCase()
                  .slice(0, 2) || 'ST';

                return (
                  <div
                    key={student.id}
                    className="border-2 border-[#2563EB]/40 dark:border-[#2563EB]/50 rounded-2xl p-5 flex flex-col justify-between gap-4.5 bg-gradient-to-br from-[#FFFFFF] via-[#F1F5F9] to-[#EBE2CD] dark:from-[#111827] dark:via-[#151D11] dark:to-[#121A0E] hover:border-[#2563EB] hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 shadow-md group"
                  >
                    {/* Header: Avatar, Name, IDs & Status Indicator */}
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#60A5FA] border-2 border-[#2563EB]/40 flex items-center justify-center font-black text-[#FFFFFF] text-base shrink-0 shadow-md mt-0.5">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <h4
                              className="font-black text-lg leading-snug truncate text-[#020617] dark:text-[#E8F3D6] tracking-tight"
                              title={student.name}
                            >
                              {student.name}
                            </h4>
                            <div className="flex items-center gap-1.5 flex-wrap mt-1">
                              {student.id && (
                                <span className="text-[11px] font-mono font-black px-2 py-0.5 rounded-lg border-2 border-[#2563EB]/30 bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]">
                                  ID: {student.id}
                                </span>
                              )}
                              {student.enrollmentId && (
                                <span className="text-[11px] font-mono font-black px-2 py-0.5 rounded-lg border-2 border-[#CBD5E1] dark:border-[#1E293B] bg-[#F1F5F9] dark:bg-[#111827] text-[#0F172A] dark:text-[#E8F3D6]">
                                  {student.enrollmentId}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Status Badge Indicator */}
                        <span
                          className={`text-xs font-black px-2.5 py-1 rounded-xl border-2 shrink-0 shadow-xs uppercase tracking-wider ${
                            student.paymentStatus === 'paid'
                              ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/50'
                              : student.paymentStatus === 'partially_paid'
                              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/50'
                              : 'bg-rose-500/20 text-rose-800 dark:text-rose-300 border-rose-500/50'
                          }`}
                        >
                          {student.paymentStatus === 'paid' ? '✓ Paid' : student.paymentStatus === 'partially_paid' ? '⏳ Partial' : '✕ Unpaid'}
                        </span>
                      </div>

                      {/* Contact Info Card */}
                      <div className="p-3 rounded-xl border-2 border-[#CBD5E1] dark:border-[#1E293B] bg-[#FFFFFF]/80 dark:bg-[#111827]/60 text-xs space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-mono font-black text-[#0F172A] dark:text-[#E8F3D6] text-sm">
                            <Phone className="w-4 h-4 text-[#2563EB] shrink-0" />
                            <span>+91 {student.phone}</span>
                          </div>
                          <a
                            href={`tel:+91${student.phone}`}
                            className="text-xs font-black px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] shadow-sm transition-all"
                          >
                            Call
                          </a>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#0F172A] dark:text-[#E8F3D6]">
                          <Mail className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <span className="truncate" title={student.email}>{student.email}</span>
                        </div>
                      </div>

                      {/* Enrolled Course & Duration Details */}
                      <div className="p-3 rounded-xl border-2 border-[#CBD5E1] dark:border-[#1E293B] bg-[#FFFFFF]/80 dark:bg-[#111827]/60 text-xs space-y-2">
                        <div className="font-black text-sm tracking-tight flex items-center gap-2 text-[#0F172A] dark:text-[#E8F3D6]">
                          <BookOpen className="w-4 h-4 text-[#2563EB] shrink-0" />
                          <span className="truncate">{student.enrolledCourseName}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs gap-2 pt-1.5 border-t border-[#CBD5E1] dark:border-[#1E293B]">
                          <div className="flex items-center gap-1.5 font-black text-[#0F172A] dark:text-[#E8F3D6]">
                            <Clock className="w-4 h-4 text-[#2563EB] shrink-0" />
                            <span>{course?.duration || '1 Month Practical'}</span>
                          </div>
                          <div className="flex items-center gap-1.5 font-mono font-black text-[#0F172A] dark:text-[#E8F3D6]">
                            <Calendar className="w-4 h-4 text-[#2563EB] shrink-0" />
                            <span>{student.enrollmentDate}</span>
                          </div>
                        </div>
                      </div>

                      {/* PROPER VERTICAL FEES STATUS BLOCK */}
                      <div className="p-3.5 rounded-xl border-2 border-[#2563EB]/40 dark:border-[#1E293B] bg-[#FFFFFF] dark:bg-[#111827]/90 space-y-2.5 shadow-sm">
                        {/* Header with Fee Status & Dropdown */}
                        <div className="flex items-center justify-between pb-2 border-b border-[#CBD5E1] dark:border-[#1E293B]">
                          <span className="text-[11px] font-black uppercase tracking-wider font-sans text-[#2563EB] dark:text-[#60A5FA] flex items-center gap-1.5">
                            <IndianRupee className="w-3.5 h-3.5" />
                            <span>Vertical Fee Status</span>
                          </span>
                          <select
                            value={student.paymentStatus}
                            onChange={e => handleTableFeeStatusChange(student, e.target.value as PaymentStatus)}
                            aria-label={`Fee Status for ${student.name}`}
                            className={`text-xs font-black px-2.5 py-1 rounded-lg border-2 cursor-pointer focus:outline-none transition-all shrink-0 shadow-xs ${
                              student.paymentStatus === 'paid'
                                ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/50'
                                : student.paymentStatus === 'partially_paid'
                                ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/50'
                                : 'bg-rose-500/20 text-rose-800 dark:text-rose-300 border-rose-500/50'
                            }`}
                          >
                            <option value="paid" className="bg-[#FFFFFF] text-emerald-800 font-bold">✓ Paid</option>
                            <option value="unpaid" className="bg-[#FFFFFF] text-rose-800 font-bold">✕ Unpaid</option>
                            {student.paymentStatus === 'partially_paid' && (
                              <option value="partially_paid" className="bg-[#FFFFFF] text-amber-800 font-bold">⏳ Partial</option>
                            )}
                          </select>
                        </div>

                        {/* Vertical Row 1: Total Course Fee */}
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[#0F172A] dark:text-[#94A3B8]">Total Course Fee:</span>
                          <span className="font-mono font-black text-sm text-[#020617] dark:text-[#FFFFFF]">₹{totalFee.toLocaleString('en-IN')}</span>
                        </div>

                        {/* Vertical Row 2: Total Paid */}
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[#0F172A] dark:text-[#94A3B8]">Total Paid:</span>
                          <span className="font-mono font-black text-base text-emerald-700 dark:text-emerald-400">
                            +₹{paid.toLocaleString('en-IN')}
                          </span>
                        </div>

                        {/* Vertical Row 3: Remaining Due / Balance */}
                        <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#CBD5E1] dark:border-[#1E293B]">
                          <span className="font-bold text-[#0F172A] dark:text-[#94A3B8]">Remaining Due / Balance:</span>
                          {balance > 0 ? (
                            <span className="text-xs font-black text-rose-700 dark:text-rose-400 bg-rose-500/20 border-2 border-rose-400 px-2.5 py-0.5 rounded-lg shadow-xs font-mono">
                              ₹{balance.toLocaleString('en-IN')} Due
                            </span>
                          ) : (
                            <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 bg-emerald-500/20 border-2 border-emerald-400 px-2.5 py-0.5 rounded-lg font-mono">
                              ₹0 ✓ Paid
                            </span>
                          )}
                        </div>

                        {/* Vertical Row 4: Mode & Progress Bar */}
                        <div className="space-y-1.5 pt-1.5 border-t border-[#CBD5E1] dark:border-[#1E293B]">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-mono uppercase font-black px-2 py-0.5 rounded-md bg-[#2563EB]/15 border border-[#2563EB]/30 text-[#2563EB] dark:text-[#60A5FA]">
                              Mode: {student.paymentMethod || 'UPI'}
                            </span>
                            <span className="font-black text-[#2563EB] dark:text-[#60A5FA]">
                              {percentPaid}% Cleared
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-[#CBD5E1] dark:bg-neutral-800 border border-[#CBD5E1] dark:border-neutral-700 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#2563EB] to-[#60A5FA] rounded-full transition-all duration-300"
                              style={{ width: `${percentPaid}%` }}
                            />
                          </div>
                        </div>

                        {student.notes && (
                          <p
                            className="text-xs font-bold italic truncate pt-1.5 border-t border-[#CBD5E1] dark:border-[#1E293B] text-[#0F172A] dark:text-[#94A3B8]"
                            title={student.notes}
                          >
                            "{student.notes}"
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons Footer with Olive & Beige styling */}
                    <div className="pt-3 border-t-2 border-[#CBD5E1] dark:border-[#1E293B] grid grid-cols-4 gap-2">
                      <button
                        onClick={() => handleDownloadStudentInvoicePdf(student)}
                        className="py-2 px-2 text-xs font-black text-[#2563EB] dark:text-[#60A5FA] hover:text-[#FFFFFF] hover:bg-[#2563EB] bg-[#2563EB]/15 border-2 border-[#2563EB]/40 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer group"
                        title="Download Tax Invoice PDF"
                      >
                        <Download className="w-4 h-4 text-[#2563EB] group-hover:text-[#FFFFFF] transition-colors" />
                        <span>PDF</span>
                      </button>
                      <button
                        onClick={() => onGenerateInvoiceForStudent(student)}
                        className="py-2 px-2 text-xs font-black text-[#2563EB] dark:text-[#60A5FA] hover:text-[#FFFFFF] hover:bg-[#2563EB] bg-[#2563EB]/15 border-2 border-[#2563EB]/40 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer group"
                        title="View / Record Invoice"
                      >
                        <Receipt className="w-4 h-4 text-[#2563EB] group-hover:text-[#FFFFFF] transition-colors" />
                        <span>Bill</span>
                      </button>
                      <button
                        onClick={() => openEditModal(student)}
                        className="py-2 px-2 text-xs font-black text-[#2563EB] dark:text-[#60A5FA] hover:text-[#FFFFFF] hover:bg-[#2563EB] bg-[#2563EB]/15 border-2 border-[#2563EB]/40 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer group"
                        title="Edit Student Info"
                      >
                        <Edit3 className="w-4 h-4 text-[#2563EB] group-hover:text-[#FFFFFF] transition-colors" />
                        <span>Edit</span>
                      </button>
                      <button
                        onClick={() => handleInitiateDelete(student)}
                        className="py-2 px-2 text-xs font-black text-rose-600 dark:text-rose-400 hover:text-white hover:bg-rose-600 bg-rose-500/15 border-2 border-rose-500/40 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer group"
                        title="Delete Student"
                      >
                        <Trash2 className="w-4 h-4 text-rose-600 group-hover:text-white transition-colors" />
                        <span>Del</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Admission / Edit Student Modal (Compact mobile-fitted & scrollable layout) */}
      {showModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-1.5 sm:p-3 bg-black/75 backdrop-blur-sm overflow-y-auto"
            style={{ width: '100vw', height: '100dvh' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-admission-modal-title"
          >
            <form
              onSubmit={handleSaveStudent}
              className="mobile-sheet-modal bg-neutral-900 border border-neutral-800 rounded-2xl flex flex-col overflow-hidden shadow-2xl"
              style={{ width: '100%', maxWidth: '27rem', maxHeight: 'calc(100dvh - 12px)' }}
            >
              {/* Compact Pinned Modal Header */}
              <div className="shrink-0 px-3 sm:px-4 py-2 border-b border-neutral-800 bg-neutral-900">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3
                      id="student-admission-modal-title"
                      className="text-sm sm:text-base font-black tracking-tight text-neutral-100 truncate leading-tight"
                    >
                      {editingStudent ? 'Edit Student Details' : 'New Student Admission'}
                    </h3>
                    <p className="text-[10px] text-neutral-400 font-semibold truncate leading-tight mt-0.5">
                      {editingStudent ? `Updating ${editingStudent.id}` : 'Auto-generated ID & Enrollment Number'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const el = modalScrollRef.current;
                        if (!el) return;
                        const isNearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
                        el.scrollTo({
                          top: isNearBottom ? 0 : el.scrollTop + Math.max(140, el.clientHeight * 0.6),
                          behavior: 'smooth',
                        });
                      }}
                      title="Scroll form fields"
                      className="flex items-center gap-1 px-2 py-1 text-[10px] font-black rounded-lg bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA] border border-[#2563EB]/35 hover:bg-[#2563EB] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                    >
                      <ArrowUpDown className="w-2.5 h-2.5" />
                      <span>Scroll</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseModal}
                      aria-label="Close modal"
                      className="w-7 h-7 flex items-center justify-center text-neutral-400 hover:text-neutral-100 bg-neutral-950 sm:bg-transparent hover:bg-neutral-800 border border-neutral-800 sm:border-transparent rounded-lg transition-colors shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Compact Touch-Scrollable Form Body */}
              <div
                ref={modalScrollRef}
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden modal-scroll-area px-3 sm:px-4 py-2 space-y-2"
                style={{
                  maxHeight: 'calc(100dvh - 108px)',
                  overflowY: 'auto',
                  WebkitOverflowScrolling: 'touch',
                }}
              >
                {!editingStudent && (
                  <div className="px-2.5 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg flex items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5 text-neutral-300 font-medium min-w-0 truncate">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
                      <span className="truncate">Enrolling multiple students from a spreadsheet?</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        handleCloseModal();
                        setIsBulkImportOpen(true);
                      }}
                      className="text-[#2563EB] dark:text-[#60A5FA] hover:underline font-black shrink-0 cursor-pointer whitespace-nowrap"
                    >
                      Bulk Import Excel →
                    </button>
                  </div>
                )}

                {formError && (
                  <div className="px-2.5 py-1.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-[11px] font-bold text-rose-500 dark:text-rose-400 break-words">
                    {formError}
                  </div>
                )}

                {/* Student Name */}
                <div className="min-w-0">
                  <label className="block text-[10px] font-black text-neutral-300 uppercase tracking-wider mb-0.5">
                    Student Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={e => setFormName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full min-w-0 max-w-full box-border px-2.5 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs font-medium text-neutral-100 focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                {/* Mobile & Email (2 columns on both mobile & desktop for compact vertical fit) */}
                <div className="grid grid-cols-2 gap-2 min-w-0">
                  <div className="min-w-0">
                    <label className="block text-[10px] font-black text-neutral-300 uppercase tracking-wider mb-0.5 truncate">
                      Mobile Number (+91) *
                    </label>
                    <div className="relative min-w-0">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono font-bold text-neutral-500 pointer-events-none">
                        +91
                      </span>
                      <input
                        type="tel"
                        required
                        maxLength={10}
                        value={formPhone}
                        onChange={e => setFormPhone(e.target.value.replace(/\D/g, ''))}
                        placeholder="9825012345"
                        className="w-full min-w-0 max-w-full box-border pl-8 pr-2 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs font-mono font-medium text-neutral-100 focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label className="block text-[10px] font-black text-neutral-300 uppercase tracking-wider mb-0.5 truncate">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={formEmail}
                      onChange={e => setFormEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="w-full min-w-0 max-w-full box-border px-2.5 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs font-medium text-neutral-100 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                {/* Course Selector */}
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <label className="block text-[10px] font-black text-neutral-300 uppercase tracking-wider">
                      Select Course *
                    </label>
                    <div className="flex items-center gap-2 text-[10px] text-neutral-400 font-mono">
                      <span className="font-semibold">Duration: {selectedCourse?.duration}</span>
                      <span className="text-[#2563EB] dark:text-[#60A5FA] font-black">Standard Fee: ₹{courseFee.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                  <select
                    value={formCourseId}
                    onChange={e => setFormCourseId(e.target.value)}
                    className="w-full min-w-0 max-w-full box-border px-2.5 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs font-semibold text-neutral-100 focus:outline-none focus:border-[#2563EB]"
                  >
                    {courses.map(course => (
                      <option key={course.id} value={course.id}>
                        {course.name} ({course.duration} · ₹{course.fee.toLocaleString('en-IN')})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Fee Status (Dropbox: Paid / Unpaid) & Amount Paid (2 columns on mobile & desktop) */}
                <div className="grid grid-cols-2 gap-2 min-w-0">
                  <div className="min-w-0">
                    <label className="block text-[10px] font-black text-neutral-300 uppercase tracking-wider mb-0.5 truncate">
                      Fee Status (Dropbox) *
                    </label>
                    <select
                      value={formFeeStatus}
                      onChange={e => handleFormFeeStatusChange(e.target.value as PaymentStatus)}
                      className="w-full min-w-0 max-w-full box-border px-2 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs font-bold text-neutral-100 focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="paid" className="bg-neutral-900 text-emerald-400 font-semibold">
                        ✓ Paid (Full Fee: ₹{courseFee.toLocaleString('en-IN')})
                      </option>
                      <option value="unpaid" className="bg-neutral-900 text-rose-400 font-semibold">
                        ✕ Unpaid (₹0 Due)
                      </option>
                      <option value="partially_paid" className="bg-neutral-900 text-amber-400 font-semibold">
                        ⏳ Partially Paid
                      </option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <label className="block text-[10px] font-black text-neutral-300 uppercase tracking-wider truncate">
                        Amount Paid (₹)
                      </label>
                      <span className="text-[10px] text-neutral-500 font-mono font-semibold truncate">
                        Bal: ₹{Math.max(0, courseFee - formAmountPaid).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={courseFee}
                      value={formAmountPaid}
                      onChange={e => handleFormAmountPaidChange(Number(e.target.value))}
                      className="w-full min-w-0 max-w-full box-border px-2.5 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs font-mono font-bold text-neutral-100 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                {/* Phase Selection (Phase 1 Keval / Phase 2 Hiren / Phase 3 Shweta) */}
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block text-[10px] font-black text-neutral-300 uppercase tracking-wider">
                      Assign Phase Workflow *
                    </label>
                    <span className="text-[10px] text-neutral-400 font-medium truncate">
                      {formPhase === 1 && 'Phase 1 (Keval): Baseline intake'}
                      {formPhase === 2 && 'Phase 2 (Hiren): Excludes from P1'}
                      {formPhase === 3 && 'Phase 3 (Shweta): Excludes from P1 & P2'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setFormPhase(1)}
                      className={`min-w-0 py-1.5 px-1.5 rounded-lg border text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
                        formPhase === 1
                          ? 'bg-[#2563EB] text-[#FFFFFF] border-[#1D4ED8] shadow-sm font-black'
                          : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-[#2563EB]/60 font-bold'
                      }`}
                    >
                      <span className="text-[11px] leading-tight truncate">Phase 1</span>
                      <span className="text-[10px] opacity-90 font-mono leading-tight truncate">· Keval</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormPhase(2)}
                      className={`min-w-0 py-1.5 px-1.5 rounded-lg border text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
                        formPhase === 2
                          ? 'bg-[#2563EB] text-[#FFFFFF] border-[#1D4ED8] shadow-sm font-black'
                          : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-[#2563EB]/60 font-bold'
                      }`}
                    >
                      <span className="text-[11px] leading-tight truncate">Phase 2</span>
                      <span className="text-[10px] opacity-90 font-mono leading-tight truncate">· Hiren</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormPhase(3)}
                      className={`min-w-0 py-1.5 px-1.5 rounded-lg border text-center transition-all cursor-pointer flex items-center justify-center gap-1 ${
                        formPhase === 3
                          ? 'bg-[#2563EB] text-[#FFFFFF] border-[#1D4ED8] shadow-sm font-black'
                          : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-[#2563EB]/60 font-bold'
                      }`}
                    >
                      <span className="text-[11px] leading-tight truncate">Phase 3</span>
                      <span className="text-[10px] opacity-90 font-mono leading-tight truncate">· Shweta</span>
                    </button>
                  </div>
                </div>

                {/* Enrollment Date & Payment Method */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 min-w-0">
                  <div className="min-w-0 sm:col-span-5">
                    <label className="block text-[10px] font-black text-neutral-300 uppercase tracking-wider mb-0.5">
                      Enrollment Date
                    </label>
                    <input
                      type="date"
                      value={formEnrollmentDate}
                      onChange={e => setFormEnrollmentDate(e.target.value)}
                      className="w-full min-w-0 max-w-full block box-border px-2.5 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs font-mono font-semibold text-neutral-100 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>

                  <div className="min-w-0 sm:col-span-7">
                    <label className="block text-[10px] font-black text-neutral-300 uppercase tracking-wider mb-0.5">
                      Payment Method
                    </label>
                    <div className="grid grid-cols-4 gap-1 min-w-0">
                      {(['UPI', 'Cash', 'Bank Transfer', 'Card'] as PaymentMethod[]).map(method => (
                        <button
                          type="button"
                          key={method}
                          onClick={() => setFormPaymentMethod(method)}
                          className={`min-w-0 py-1.5 px-1 text-[10px] tracking-tight rounded-lg border text-center transition-all cursor-pointer truncate ${
                            formPaymentMethod === method
                              ? 'bg-[#2563EB] text-[#FFFFFF] border-[#1D4ED8] font-black shadow-2xs'
                              : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-[#2563EB]/60 font-bold'
                          }`}
                        >
                          {method}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Notes */}
                <div className="min-w-0">
                  <label className="block text-[10px] font-black text-neutral-300 uppercase tracking-wider mb-0.5">
                    Administrative Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={e => setFormNotes(e.target.value)}
                    placeholder="e.g. Paid first installment via UPI. Batch timings confirmed."
                    className="w-full min-w-0 max-w-full box-border px-2.5 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-xs font-medium text-neutral-100 focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* Compact Pinned Modal Actions Footer */}
              <div className="shrink-0 flex items-center justify-end gap-2 px-3 sm:px-4 py-2 border-t border-neutral-800 bg-neutral-900">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="flex-1 sm:flex-none px-3.5 py-1.5 text-xs font-bold text-neutral-300 hover:text-neutral-100 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 rounded-lg transition-colors cursor-pointer text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-none px-4 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] font-black text-xs rounded-lg shadow-sm transition-all cursor-pointer border border-[#1D4ED8] text-center whitespace-nowrap"
                >
                  {editingStudent ? 'Save Changes' : 'Confirm Admission'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* In-App Delete Student Confirmation Modal */}
      {studentToDelete &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-sm overflow-hidden">
            <div className="modal-viewport-fit max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl overflow-y-auto modal-scroll-area p-4 sm:p-6 shadow-2xl space-y-4 sm:space-y-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-neutral-100">Delete Student Admission</h3>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Are you sure you want to remove this student?
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setStudentToDelete(null)}
                  className="text-neutral-400 hover:text-neutral-200 p-1 rounded-lg shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Student Preview Card */}
              <div className="bg-neutral-950 border border-neutral-800/90 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-neutral-400 shrink-0">Student Name:</span>
                  <span className="font-bold text-neutral-100 text-sm truncate">{studentToDelete.name}</span>
                </div>
                <div className="flex items-center justify-between gap-2 font-mono">
                  <span className="text-neutral-400 shrink-0">Student ID:</span>
                  <span className="text-orange-400 font-semibold truncate">{studentToDelete.id}</span>
                </div>
                <div className="flex items-center justify-between gap-2 font-mono">
                  <span className="text-neutral-400 shrink-0">Contact:</span>
                  <span className="text-neutral-300 truncate">+91 {studentToDelete.phone}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-neutral-400 shrink-0">Course:</span>
                  <span className="text-neutral-300 font-medium truncate max-w-[180px] sm:max-w-[210px]">
                    {studentToDelete.enrolledCourseName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-neutral-800 pt-2 font-mono">
                  <span className="text-neutral-400 shrink-0">Fee Status:</span>
                  <span className="text-neutral-200 text-right">
                    ₹{studentToDelete.totalPaid.toLocaleString('en-IN')} paid of ₹{studentToDelete.agreedFee.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Cascade option */}
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-neutral-300 select-none bg-neutral-950/60 p-3 rounded-xl border border-neutral-800">
                <input
                  type="checkbox"
                  checked={deleteFinancials}
                  onChange={e => setDeleteFinancials(e.target.checked)}
                  className="mt-0.5 rounded border-neutral-700 text-orange-600 focus:ring-orange-500 cursor-pointer shrink-0"
                />
                <span>Also delete associated Tax Invoice and Payment Receipts for this student</span>
              </label>

              {/* Action buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setStudentToDelete(null)}
                  className="px-4 py-2 text-xs font-semibold text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors flex items-center gap-1.5 shadow-md shadow-rose-950/50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Yes, Delete Student</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Bulk Student Import from Excel / Spreadsheet Modal */}
      <BulkStudentImportModal
        isOpen={isBulkImportOpen}
        courses={courses}
        onClose={() => setIsBulkImportOpen(false)}
        onSuccess={count => {
          setImportSuccessMsg(
            `Successfully imported ${count} students from Excel! Student IDs, Enrollment Numbers, and Invoices generated.`
          );
          setTimeout(() => setImportSuccessMsg(null), 8000);
        }}
      />
    </div>
  );
};
