import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    Alert,
    Modal,
    TextInput,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import { hasPermission, isSuperAdmin } from '../../utils/permissions';

export default function MoreScreen({ navigation, onTabSelect }: { navigation?: any; onTabSelect?: (tab: string) => void }) {
    const [user, setUser] = useState<any>(null);

    const refreshUser = useCallback(async () => {
        try {
            const raw = await AsyncStorage.getItem('user');
            if (raw) setUser(JSON.parse(raw));

            // Silently sync latest permissions and profile from /auth/me
            const res = await apiClient.get('/auth/me');
            if (res.data?.user) {
                setUser(res.data.user);
                await AsyncStorage.setItem('user', JSON.stringify(res.data.user));
            }
        } catch {
            // retain existing user state if offline
        }
    }, []);

    useEffect(() => {
        refreshUser();
    }, [refreshUser]);

    // Permission gates for Management Console features
    const canViewManagerApprovals = useMemo(() => {
        return (
            isSuperAdmin(user) ||
            hasPermission(user, ['leave.approve_manager', 'leave.approve_hr', 'leave.view_team']) ||
            ['Reporting Manager', 'Project Manager', 'HR Admin', 'Super Admin', 'Management'].includes(user?.role)
        );
    }, [user]);

    const canViewAdminConsole = useMemo(() => {
        return (
            isSuperAdmin(user) ||
            hasPermission(user, ['leave.approve_manager', 'leave.approve_hr', 'leave.view_all']) ||
            ['Reporting Manager', 'Project Manager', 'HR Admin', 'Super Admin', 'Management'].includes(user?.role)
        );
    }, [user]);

    const canViewTeamLeaveCalendar = useMemo(() => {
        return (
            isSuperAdmin(user) ||
            hasPermission(user, ['leave.view_team', 'leave.view_all']) ||
            ['Reporting Manager', 'Project Manager', 'HR Admin', 'Super Admin', 'Management'].includes(user?.role)
        );
    }, [user]);

    const canViewTeamMonitoring = useMemo(() => {
        return (
            isSuperAdmin(user) ||
            hasPermission(user, ['attendance.view_team', 'attendance.view_all', 'timesheet.view_team']) ||
            ['Reporting Manager', 'Project Manager', 'Management', 'Super Admin'].includes(user?.role)
        );
    }, [user]);

    const canViewPortfolio = useMemo(() => {
        return (
            isSuperAdmin(user) ||
            hasPermission(user, ['project.view_all', 'project.create']) ||
            ['Project Manager', 'Super Admin', 'Management'].includes(user?.role)
        );
    }, [user]);

    const canManageLeaveTypes = useMemo(() => {
        return isSuperAdmin(user) || hasPermission(user, 'leave.manage_types') || user?.role === 'HR Admin';
    }, [user]);

    const canManageCalendarEvents = useMemo(() => {
        return isSuperAdmin(user) || hasPermission(user, 'calendar.manage_holidays') || user?.role === 'HR Admin';
    }, [user]);

    const canAccessAdminHub = useMemo(() => {
        return (
            isSuperAdmin(user) ||
            user?.role === 'HR Admin' ||
            hasPermission(user, [
                'role.view',
                'role.edit',
                'user.view_directory',
                'user.create',
                'user.edit_profile',
                'audit.view',
                'leave.manage_types',
            ])
        );
    }, [user]);

    const canViewHrProfiles = useMemo(() => {
        return (
            isSuperAdmin(user) ||
            user?.role === 'HR Admin' ||
            hasPermission(user, ['user.view_directory', 'user.edit_profile', 'user.create'])
        );
    }, [user]);

    const canProcessYearEnd = useMemo(() => {
        return isSuperAdmin(user) || user?.role === 'HR Admin' || hasPermission(user, 'leave.adjust_balance');
    }, [user]);

    const canAdjustBalance = useMemo(() => {
        return isSuperAdmin(user) || user?.role === 'HR Admin' || hasPermission(user, 'leave.adjust_balance');
    }, [user]);

    const canViewWorkSettings = useMemo(() => {
        return isSuperAdmin(user) || user?.role === 'HR Admin' || hasPermission(user, ['timesheet.export', 'leave.manage_types']);
    }, [user]);

    const canCreateUser = useMemo(() => {
        return isSuperAdmin(user) || user?.role === 'HR Admin' || hasPermission(user, 'user.create');
    }, [user]);

    const hasAnyManagementAccess = useMemo(() => {
        return (
            canViewAdminConsole ||
            canViewTeamLeaveCalendar ||
            canViewTeamMonitoring ||
            canViewPortfolio ||
            canManageLeaveTypes ||
            canManageCalendarEvents ||
            canAccessAdminHub ||
            canViewHrProfiles ||
            canProcessYearEnd ||
            canViewWorkSettings ||
            canCreateUser
        );
    }, [
        canViewAdminConsole,
        canViewTeamLeaveCalendar,
        canViewTeamMonitoring,
        canViewPortfolio,
        canManageLeaveTypes,
        canManageCalendarEvents,
        canAccessAdminHub,
        canViewHrProfiles,
        canProcessYearEnd,
        canViewWorkSettings,
        canCreateUser,
    ]);

    // Change Password State
    const [changePasswordVisible, setChangePasswordVisible] = useState(false);
    const [currentPass, setCurrentPass] = useState('');
    const [newPass, setNewPass] = useState('');
    const [confirmPass, setConfirmPass] = useState('');
    const [changingPassword, setChangingPassword] = useState(false);

    const handleChangePassword = async () => {
        if (!newPass || newPass.trim().length < 6) {
            Alert.alert('Invalid Password', 'New password must be at least 6 characters');
            return;
        }
        if (newPass !== confirmPass) {
            Alert.alert('Mismatch', 'New password and confirmation do not match');
            return;
        }
        try {
            setChangingPassword(true);
            const res = await apiClient.post('/auth/change-password', {
                currentPassword: currentPass,
                newPassword: newPass.trim(),
            });
            Alert.alert('Success', res.data?.message || 'Password changed successfully');
            setChangePasswordVisible(false);
            setCurrentPass('');
            setNewPass('');
            setConfirmPass('');
        } catch (err: any) {
            Alert.alert('Failed', err.response?.data?.message || 'Failed to update password');
        } finally {
            setChangingPassword(false);
        }
    };

    const handleForgotPasswordPress = async () => {
        try {
            const res = await apiClient.get('/auth/super-admin-contact');
            const contact = res.data
            Alert.alert(
                'Forgot Password',
                `To reset your password, please contact your Super Admin:\n\n👤 Super Admin(CEO) `,
                [{ text: 'OK' }]
            );
        } catch {
            Alert.alert(
                'Forgot Password',
                'To reset your password, please contact your Super Admin (Vikram Rathore).\n\nEmail: super.admin@feathrtech.internal',
                [{ text: 'OK' }]
            );
        }
    };

    const handleLogout = () => {
        Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Sign Out',
                style: 'destructive',
                onPress: async () => {
                    await AsyncStorage.removeItem('token');
                    await AsyncStorage.removeItem('user');
                    if (navigation) navigation.replace('Login');
                },
            },
        ]);
    };

    const userInitials = user?.fullName
        ? user.fullName.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase()
        : 'U';

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.topBar}>
                <Text style={styles.topTitle}>More & Settings</Text>
            </View>

            <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Profile Card */}
                <View style={styles.profileCard}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{userInitials}</Text>
                    </View>
                    <View style={styles.profileTextCol}>
                        <Text style={styles.userName}>{user?.fullName || 'User Profile'}</Text>
                        <Text style={styles.userRole}>{user?.role || 'Employee'} · {user?.department || 'Engineering'}</Text>
                        <Text style={styles.userEmail}>{user?.email || 'user@feathrtech.internal'}</Text>
                    </View>
                </View>

                {/* Manager / Admin shortcuts */}
                {hasAnyManagementAccess && (
                    <View style={styles.sectionCard}>
                        <Text style={styles.sectionHeading}>MANAGEMENT CONSOLE</Text>

                        {canCreateUser && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('CreateUserAccount')}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Create User Account</Text>
                                    <Text style={styles.itemSub}>Provision accounts, assign approvers & set temp passwords</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canViewManagerApprovals && (
                            <TouchableOpacity
                                style={styles.itemRow}
                                onPress={() => navigation?.navigate('ManagerDashboard')}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Manager Approvals Hub</Text>
                                    <Text style={styles.itemSub}>Review pending requests, approvals & team leaves</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canViewAdminConsole && (
                            <TouchableOpacity
                                style={[styles.itemRow, canViewManagerApprovals && styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('AdminDashboard')}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Admin Console & Approvals</Text>
                                    <Text style={styles.itemSub}>Review leave requests & balance ledger</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canViewTeamLeaveCalendar && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('TeamLeaveCalendar')}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Team Leave Calendar</Text>
                                    <Text style={styles.itemSub}>View department schedule & overlaps</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canViewTeamMonitoring && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('TeamMonitoring')}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Team Monitoring </Text>
                                    <Text style={styles.itemSub}>Workload %, Utilisation %, Overdue & Capacity</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canViewTeamMonitoring && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('AttendanceDashboard')}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Team Attendance Roster</Text>
                                    <Text style={styles.itemSub}>Daily roster, late/absent breakdown & overrides</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canViewPortfolio && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('Portfolio')}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Portfolio & Project Timeline</Text>
                                    <Text style={styles.itemSub}>Gantt charts, milestones & health </Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canManageLeaveTypes && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('LeaveTypeManagement', { initialTab: 'edit' })}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Leave Types & Policy Rules</Text>
                                    <Text style={styles.itemSub}>Edit quotas, accrual, carry-forward & workflow</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canAdjustBalance && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('AdminHub', { initialTab: 'operations', openAdjustModal: true })}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Balance Adjustments</Text>
                                    <Text style={styles.itemSub}>Credit or debit leave for one employee or many (from a file)</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canManageCalendarEvents && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('ManageCalendarEvents')}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Manage Offs & Celebrations</Text>
                                    <Text style={styles.itemSub}>Declare company offs, holidays, birthdays & celebrations</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canAccessAdminHub && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('AdminHub')}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Admin Hub & Governance </Text>
                                    <Text style={styles.itemSub}>Policies, workflows, HR profiles, year-end & imports</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canViewHrProfiles && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('AdminHub', { initialTab: 'directory' })}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Employee HR Profiles (Table 12)</Text>
                                    <Text style={styles.itemSub}>Edit joining date, DOB, department, manager & active status</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canProcessYearEnd && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('AdminHub', { initialTab: 'operations' })}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Year-End Processing & Imports</Text>
                                    <Text style={styles.itemSub}>Preview carry-forward, lapse, encashment & spreadsheet imports</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}

                        {canViewWorkSettings && (
                            <TouchableOpacity
                                style={[styles.itemRow, styles.itemRowBorder]}
                                onPress={() => navigation?.navigate('Settings')}
                                activeOpacity={0.7}
                            >
                                <View style={styles.itemTextCol}>
                                    <Text style={styles.itemTitle}>Settings & Configurations</Text>
                                    <Text style={styles.itemSub}>Attendance timings, geofencing & company parameters</Text>
                                </View>
                                <Text style={styles.itemChevron}>›</Text>
                            </TouchableOpacity>
                        )}


                    </View>
                )}

                {/* Time & Timesheet (SCR-TK-06) */}
                <View style={styles.sectionCard}>
                    <Text style={styles.sectionHeading}>TIME & WORKLOAD</Text>

                    <TouchableOpacity
                        style={styles.itemRow}
                        onPress={() => navigation?.navigate('Timesheet')}
                        activeOpacity={0.7}
                    >
                        {/* <Text style={styles.itemEmoji}>⏱️</Text> */}
                        <View style={styles.itemTextCol}>
                            <Text style={styles.itemTitle}>Timesheet & Time Logging</Text>
                            <Text style={styles.itemSub}>Weekly logged hours, attended hours & log task time</Text>
                        </View>
                        <Text style={styles.itemChevron}>›</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.itemRow, styles.itemRowBorder]}
                        onPress={() => navigation?.navigate('AttendanceDetail')}
                        activeOpacity={0.7}
                    >
                        <View style={styles.itemTextCol}>
                            <Text style={styles.itemTitle}>Attendance & Shift History</Text>
                            <Text style={styles.itemSub}>Monthly calendar, in/out timestamps, hours & selfies</Text>
                        </View>
                        <Text style={styles.itemChevron}>›</Text>
                    </TouchableOpacity>
                </View>

                {/* General Features */}
                <View style={styles.sectionCard}>
                    <Text style={styles.sectionHeading}>ORGANIZATION</Text>

                    <TouchableOpacity
                        style={styles.itemRow}
                        onPress={() => navigation?.navigate('LeavePolicy')}
                        activeOpacity={0.7}
                    >
                        <View style={styles.itemTextCol}>
                            <Text style={styles.itemTitle}>Company Leave Policy</Text>
                            <Text style={styles.itemSub}>Guidelines, allowances, entitlements & approval rules</Text>
                        </View>
                        <Text style={styles.itemChevron}>›</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.itemRow, styles.itemRowBorder]}
                        onPress={() => navigation?.navigate('CompanyCalendar')}
                        activeOpacity={0.7}
                    >
                        {/* <Text style={styles.itemEmoji}>📅</Text> */}
                        <View style={styles.itemTextCol}>
                            <Text style={styles.itemTitle}>Company Holiday Calendar</Text>
                            <Text style={styles.itemSub}>Official holidays and optional leaves</Text>
                        </View>
                        <Text style={styles.itemChevron}>›</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.itemRow, styles.itemRowBorder]}
                        onPress={() => navigation?.navigate('KanbanBoard')}
                        activeOpacity={0.7}
                    >
                        {/* <Text style={styles.itemEmoji}>⚡</Text> */}
                        <View style={styles.itemTextCol}>
                            <Text style={styles.itemTitle}>Full Kanban Board</Text>
                            <Text style={styles.itemSub}>Sprint tasks, workload, and backlog</Text>
                        </View>
                        <Text style={styles.itemChevron}>›</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.itemRow, styles.itemRowBorder]}
                        onPress={() => navigation?.navigate('Portfolio')}
                        activeOpacity={0.7}
                    >
                        {/* <Text style={styles.itemEmoji}>🗂️</Text> */}
                        <View style={styles.itemTextCol}>
                            <Text style={styles.itemTitle}>Project Portfolio & Gantt Timeline</Text>
                            <Text style={styles.itemSub}>Track milestones, project health, and schedules</Text>
                        </View>
                        <Text style={styles.itemChevron}>›</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.itemRow}
                        onPress={() => navigation?.navigate('GanttChart')}
                        activeOpacity={0.7}
                    >
                        {/* <Text style={styles.itemEmoji}>📊</Text> */}
                        <View style={styles.itemTextCol}>
                            <Text style={styles.itemTitle}>Gantt Chart & Bottlenecks</Text>
                            <Text style={styles.itemSub}>Task-wise completion & critical delay tracking</Text>
                        </View>
                        <Text style={styles.itemChevron}>›</Text>
                    </TouchableOpacity>
                </View>

                {/* Account & Security */}
                <View style={styles.sectionCard}>
                    <Text style={styles.sectionHeading}>ACCOUNT & SECURITY</Text>

                    <TouchableOpacity
                        style={styles.itemRow}
                        onPress={() => setChangePasswordVisible(true)}
                        activeOpacity={0.7}
                    >
                        {/* <Text style={styles.itemEmoji}>🔑</Text> */}
                        <View style={styles.itemTextCol}>
                            <Text style={styles.itemTitle}>Change Password</Text>
                            <Text style={styles.itemSub}>Update temporary password or set a new one</Text>
                        </View>
                        <Text style={styles.itemChevron}>›</Text>
                    </TouchableOpacity>

                    {!isSuperAdmin(user) && (
                        <TouchableOpacity
                            style={[styles.itemRow, styles.itemRowBorder]}
                            onPress={handleForgotPasswordPress}
                            activeOpacity={0.7}
                        >
                            <View style={styles.itemTextCol}>
                                <Text style={styles.itemTitle}>Forgot Password?</Text>
                                <Text style={styles.itemSub}>Contact Super Admin to reset account credentials</Text>
                            </View>
                            <Text style={styles.itemChevron}>›</Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* App Information */}
                <View style={styles.sectionCard}>
                    <Text style={styles.sectionHeading}>SYSTEM</Text>
                    <View style={styles.itemRow}>
                        {/* <Text style={styles.itemEmoji}>ℹ️</Text> */}
                        <View style={styles.itemTextCol}>
                            <Text style={styles.itemTitle}>Feathr PMS Mobile</Text>
                            <Text style={styles.itemSub}>Version 3.2.0 · Enterprise Platform</Text>
                        </View>
                    </View>
                </View>

                {/* Forgot Password Button at the last of More Tab (Non-Super Admin only) */}
                {!isSuperAdmin(user) && (
                    <TouchableOpacity
                        style={styles.forgotPasswordFooterBtn}
                        onPress={handleForgotPasswordPress}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.forgotPasswordFooterText}>
                            Forgot Password? Contact Super Admin
                        </Text>
                    </TouchableOpacity>
                )}

                {/* Logout Button */}
                <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
                    <Text style={styles.logoutBtnText}>Sign Out</Text>
                </TouchableOpacity>
            </ScrollView>

            {/* CHANGE PASSWORD MODAL */}
            <Modal
                visible={changePasswordVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setChangePasswordVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBox}>
                        <Text style={styles.modalHeader}>Change Password</Text>
                        <Text style={styles.modalSub}>
                            Account: {user?.email || 'User'}. Replace your temporary password with a secure new password.
                        </Text>

                        <Text style={styles.modalInputLabel}>CURRENT / TEMP PASSWORD</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="Enter current or temporary password"
                            placeholderTextColor="#9ca3af"
                            value={currentPass}
                            onChangeText={setCurrentPass}
                            secureTextEntry
                            autoCapitalize="none"
                        />

                        <Text style={styles.modalInputLabel}>NEW PASSWORD (MIN 6 CHARS) *</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="Enter new password"
                            placeholderTextColor="#9ca3af"
                            value={newPass}
                            onChangeText={setNewPass}
                            secureTextEntry
                            autoCapitalize="none"
                        />

                        <Text style={styles.modalInputLabel}>CONFIRM NEW PASSWORD *</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="Re-enter new password"
                            placeholderTextColor="#9ca3af"
                            value={confirmPass}
                            onChangeText={setConfirmPass}
                            secureTextEntry
                            autoCapitalize="none"
                        />

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setChangePasswordVisible(false)}
                                disabled={changingPassword}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.modalSaveBtn}
                                onPress={handleChangePassword}
                                disabled={changingPassword}
                            >
                                {changingPassword ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                    <Text style={styles.modalSaveText}>Update Password</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    topBar: {
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    topTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        gap: 14,
        paddingBottom: 40,
    },
    profileCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 14,
    },
    avatar: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.primaryText,
    },
    profileTextCol: {
        flex: 1,
    },
    userName: {
        fontSize: 16,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    userRole: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '600',
        marginTop: 2,
    },
    userEmail: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    sectionCard: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: colors.border,
    },
    sectionHeading: {
        fontSize: 11,
        fontWeight: '800',
        color: colors.textSecondary,
        letterSpacing: 0.5,
        marginBottom: 10,
    },
    itemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        gap: 12,
    },
    itemRowBorder: {
        borderTopWidth: 1,
        borderColor: colors.borderSubtle,
    },
    itemEmoji: {
        fontSize: 20,
    },
    itemTextCol: {
        flex: 1,
    },
    itemTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    itemSub: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    itemChevron: {
        fontSize: 20,
        color: colors.textMuted,
        fontWeight: 'bold',
    },
    logoutBtn: {
        backgroundColor: '#fee2e2',
        borderWidth: 1,
        borderColor: '#fca5a5',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 6,
    },
    logoutBtnText: {
        color: '#991b1b',
        fontSize: 14,
        fontWeight: '700',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    modalBox: {
        width: '100%',
        maxWidth: 420,
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 18,
    },
    modalHeader: {
        fontSize: 17,
        fontWeight: '700',
        color: '#09090b',
    },
    modalSub: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 2,
        marginBottom: 12,
        lineHeight: 16,
    },
    modalInputLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#52525b',
        marginBottom: 4,
        marginTop: 8,
    },
    modalInput: {
        borderWidth: 1,
        borderColor: '#e4e4e7',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 14,
        color: '#09090b',
        backgroundColor: '#fafafa',
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 18,
    },
    modalCancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: '#f4f4f5',
    },
    modalCancelText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#52525b',
    },
    modalSaveBtn: {
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: 8,
        backgroundColor: '#2563eb',
    },
    modalSaveText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#ffffff',
    },
    forgotPasswordFooterBtn: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        marginHorizontal: 16,
        marginBottom: 10,
        borderRadius: 8,
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
    },
    forgotPasswordFooterText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#2563eb',
    },
});

