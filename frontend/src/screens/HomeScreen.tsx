// frontend/src/screens/HomeScreen.tsx
import React, { useState } from 'react';
import { StyleSheet, View, Text, ScrollView, RefreshControl } from 'react-native';
import { colors } from '../theme/colors';
import { ActionButton } from '../components/ActionButton';

interface HomeScreenProps {
    onNavigate: (tab: string) => void;
    currentUserName?: string;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onNavigate, currentUserName = 'Employee' }) => {
    const [isCheckedIn, setIsCheckedIn] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const onRefresh = () => {
        setRefreshing(true);
        setTimeout(() => setRefreshing(false), 500);
    };

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
            {/* Header Greeting */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.greeting}>Good day,</Text>
                    <Text style={styles.userName}>{currentUserName}</Text>
                </View>
                <View style={styles.dateBadge}>
                    <Text style={styles.dateText}>Mon, 26 Oct 2026</Text>
                </View>
            </View>

            {/* Attendance Today Card (SCR-HM-01) */}
            <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                    <Text style={styles.cardLabel}>Attendance Today</Text>
                    <View style={[styles.dot, isCheckedIn ? styles.dotGreen : styles.dotGrey]} />
                </View>
                <View style={styles.attendanceRow}>
                    <View>
                        <Text style={styles.attendanceStatus}>
                            {isCheckedIn ? 'Checked in 09:42' : 'Checked out'}
                        </Text>
                        <Text style={styles.attendanceSub}>6h 18m so far today</Text>
                    </View>
                    <ActionButton
                        title={isCheckedIn ? 'Check Out' : 'Check In'}
                        variant={isCheckedIn ? 'outline' : 'primary'}
                        size="sm"
                        onPress={() => setIsCheckedIn(!isCheckedIn)}
                    />
                </View>
            </View>

            {/* Summary KPI Tiles */}
            <View style={styles.kpiRow}>
                <View style={styles.kpiTile}>
                    <Text style={styles.kpiNumber}>14.5</Text>
                    <Text style={styles.kpiLabel}>Leaves Left</Text>
                    <Text style={styles.kpiSub}>3 pending</Text>
                </View>
                <View style={styles.kpiTile}>
                    <Text style={styles.kpiNumber}>2</Text>
                    <Text style={styles.kpiLabel}>Tasks Due</Text>
                    <Text style={[styles.kpiSub, { color: colors.danger }]}>1 overdue</Text>
                </View>
                <View style={styles.kpiTile}>
                    <Text style={styles.kpiNumber}>3</Text>
                    <Text style={styles.kpiLabel}>Approvals</Text>
                    <Text style={styles.kpiSub}>To review</Text>
                </View>
            </View>

            {/* Quick Action Buttons per FRD §3.1 */}
            <Text style={styles.sectionTitle}>Quick Actions</Text>
            <View style={styles.quickActionsGrid}>
                <ActionButton
                    title="+ Apply Leave"
                    variant="primary"
                    size="md"
                    style={styles.actionBtn}
                    onPress={() => onNavigate('Leave')}
                />
                <ActionButton
                    title="+ Create Task"
                    variant="secondary"
                    size="md"
                    style={styles.actionBtn}
                    onPress={() => onNavigate('Tasks')}
                />
                <ActionButton
                    title="⏱ Log Time"
                    variant="secondary"
                    size="md"
                    style={styles.actionBtn}
                    onPress={() => alert('Log Time modal (backend connection coming soon)')}
                />
            </View>

            {/* Tasks Section Preview */}
            <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>My Tasks (Preview)</Text>
                <ActionButton
                    title="See all"
                    variant="outline"
                    size="sm"
                    onPress={() => onNavigate('Tasks')}
                />
            </View>
            <View style={styles.card}>
                <Text style={styles.taskTitle}>Fix login timeout on portal</Text>
                <Text style={styles.taskMeta}>Client Portal Revamp • Due 27 Oct</Text>
                <View style={styles.tagRow}>
                    <View style={[styles.miniBadge, { backgroundColor: colors.dangerBg }]}>
                        <Text style={[styles.miniBadgeText, { color: colors.danger }]}>Overdue</Text>
                    </View>
                    <View style={[styles.miniBadge, { backgroundColor: colors.primaryLight }]}>
                        <Text style={[styles.miniBadgeText, { color: colors.primary }]}>In Progress</Text>
                    </View>
                </View>
            </View>

            {/* Upcoming Holidays Preview */}
            <Text style={styles.sectionTitle}>Upcoming Holidays</Text>
            <View style={styles.holidayRow}>
                <View style={styles.holidayCard}>
                    <Text style={styles.holidayDate}>FRI 25 DEC</Text>
                    <Text style={styles.holidayName}>Christmas Day</Text>
                </View>
                <View style={styles.holidayCard}>
                    <Text style={styles.holidayDate}>FRI 01 JAN</Text>
                    <Text style={styles.holidayName}>New Year</Text>
                </View>
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        padding: 16,
        paddingBottom: 40,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    greeting: {
        fontSize: 14,
        color: colors.textSecondary,
    },
    userName: {
        fontSize: 20,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    dateBadge: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
    },
    dateText: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '500',
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 16,
    },
    cardHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    cardLabel: {
        fontSize: 12,
        textTransform: 'uppercase',
        fontWeight: '700',
        color: colors.textMuted,
        letterSpacing: 0.5,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    dotGreen: {
        backgroundColor: colors.success,
    },
    dotGrey: {
        backgroundColor: colors.textMuted,
    },
    attendanceRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    attendanceStatus: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    attendanceSub: {
        fontSize: 13,
        color: colors.textSecondary,
        marginTop: 2,
    },
    kpiRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 20,
        gap: 8,
    },
    kpiTile: {
        flex: 1,
        backgroundColor: colors.surface,
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
    },
    kpiNumber: {
        fontSize: 22,
        fontWeight: '800',
        color: colors.primary,
    },
    kpiLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textPrimary,
        marginTop: 2,
    },
    kpiSub: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    quickActionsGrid: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 20,
    },
    actionBtn: {
        flex: 1,
    },
    taskTitle: {
        fontSize: 15,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    taskMeta: {
        fontSize: 13,
        color: colors.textSecondary,
        marginTop: 4,
        marginBottom: 8,
    },
    tagRow: {
        flexDirection: 'row',
        gap: 6,
    },
    miniBadge: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    miniBadgeText: {
        fontSize: 11,
        fontWeight: '600',
    },
    holidayRow: {
        flexDirection: 'row',
        gap: 10,
    },
    holidayCard: {
        flex: 1,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        padding: 12,
    },
    holidayDate: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.primary,
    },
    holidayName: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textPrimary,
        marginTop: 4,
    },
});
