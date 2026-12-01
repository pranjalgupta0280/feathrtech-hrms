// frontend/src/screens/index.ts
// Centralized barrel re-export of all screen modules categorized by functional domain

// 1. Authentication
export { default as LoginScreen } from './auth/LoginScreen';
export { default as DevSuperAdminScreen } from './auth/DevSuperAdminScreen';

// 2. Tasks & Project Delivery
export { default as KanbanBoardScreen } from './tasks/KanbanBoardScreen';
export { default as CreateTaskScreen } from './tasks/CreateTaskScreen';
export { default as TaskDetailScreen } from './tasks/TaskDetailScreen';
export { default as PortfolioScreen } from './tasks/PortfolioScreen';
export { default as ProjectDetailScreen } from './tasks/ProjectDetailScreen';
export { default as GanttChartScreen } from './tasks/GanttChartScreen';

// 3. Leave Management & Policy
export { default as LeaveScreen } from './leaves/LeaveScreen';
export { default as ApplyLeaveScreen } from './leaves/ApplyLeaveScreen';
export { default as LeaveDetailScreen } from './leaves/LeaveDetailScreen';
export { default as EditLeaveRequestScreen } from './leaves/EditLeaveRequestScreen';
export { default as TeamLeaveCalendarScreen } from './leaves/TeamLeaveCalendarScreen';
export { default as LeaveTypeManagementScreen } from './leaves/LeaveTypeManagementScreen';
export { default as EditLeaveTypeScreen } from './leaves/EditLeaveTypeScreen';
export { default as LeavePolicyScreen } from './leaves/LeavePolicyScreen';

// 4. Administration & Governance
export { default as AdminDashboard } from './admin/AdminDashboard';
export { default as AdminHubScreen } from './admin/AdminHubScreen';
export { default as CreateUserAccountScreen } from './admin/CreateUserAccountScreen';
export { default as ManageCalendarEventsScreen } from './admin/ManageCalendarEventsScreen';
export { default as EmployeeDashboard } from './admin/EmployeeDashboard';
export { default as ManagerDashboard } from './admin/ManagerDashboard';
export { default as AuditLogScreen } from './admin/AuditLogScreen';

// 5. Timesheets & Team Monitoring
export { default as TimesheetScreen } from './timesheets/TimesheetScreen';
export { default as TeamMonitoringScreen } from './timesheets/TeamMonitoringScreen';

// 6. Company Calendar & Holidays
export { default as CompanyCalendarScreen } from './calendar/CompanyCalendarScreen';

// 7. Core Application Shell & Navigation
export { default as HomeScreen } from './main/HomeScreen';
export { default as MainTabsScreen } from './main/MainTabsScreen';
export { default as MoreScreen } from './main/MoreScreen';
export { default as NotificationCenterScreen } from './main/NotificationCenterScreen';

// 8. Attendance & Shift Tracking
export { default as AttendanceCheckInScreen } from './attendance/AttendanceCheckInScreen';
export { default as AttendanceDetailScreen } from './attendance/AttendanceDetailScreen';
export { default as AttendanceDashboardScreen } from './attendance/AttendanceDashboardScreen';

// 9. System Settings & Configurations
export { default as SettingsScreen } from './settings/SettingsScreen';
export { default as AttendanceSettingsScreen } from './settings/AttendanceSettingsScreen';
export { default as TaskWorkflowSettingsScreen } from './settings/TaskWorkflowSettingsScreen';
export { default as LeaveSettingsScreen } from './settings/LeaveSettingsScreen';
export { default as WorkSettingsScreen } from './settings/WorkSettingsScreen';
export { default as AuditSettingsScreen } from './settings/AuditSettingsScreen';
export { default as NotificationSettingsScreen } from './settings/NotificationSettingsScreen';
