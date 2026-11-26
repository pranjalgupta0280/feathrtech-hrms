import React from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    ScrollView,
    SafeAreaView,
    Alert,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

export default function SettingsScreen({ navigation }: { navigation: any }) {
    return (
        <SafeAreaView style={styles.safeContainer}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.headerBtn}
                    onPress={() => navigation.goBack()}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>
                <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.headerTitle}>Settings & Configurations</Text>
                    <Text style={styles.headerSub}>Manage company rules, timings & parameters</Text>
                </View>
            </View>

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* ========================================================
                    CARD 1: ATTENDANCE & SHIFTS (NAVIGATES TO DEDICATED SCREEN)
                    ======================================================== */}
                        <TouchableOpacity
                            style={styles.card}
                            onPress={() => navigation.navigate('AttendanceSettings')}
                            activeOpacity={0.7}
                        >
                            <View style={styles.cardHeader}>
                                <View style={styles.cardIconBox}>
                                    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2}>
                                        <Path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </Svg>
                                </View>
                                    <View style={{ flex: 1, marginLeft: 14 }}>
                                        <View style={styles.cardTitleRow}>
                                            <Text style={styles.cardTitle}>Attendance & Shift Rules</Text>
                                            <View style={styles.activeTag}>
                                                <Text style={styles.activeTagText}>Configured</Text>
                                            </View>
                                        </View>
                                        <Text style={styles.cardSub}>
                                            Office timings, geofencing coordinates, grace period & reminders
                                        </Text>
                                    </View>
                                <Text style={styles.chevronIcon}>›</Text>
                            </View>
                        </TouchableOpacity>

                {/* ========================================================
                    CARD 2: LEAVE & QUOTA POLICIES (PLACEHOLDER)
                    ======================================================== */}
                <TouchableOpacity
                    style={styles.card}
                    onPress={() => Alert.alert('Coming Soon', 'Leave & Quota Policy configurations will be integrated in the next update.')}
                    activeOpacity={0.7}
                >
                    <View style={styles.cardHeader}>
                        <View style={[styles.cardIconBox, { backgroundColor: '#fef3c7' }]}>
                            <Text style={{ fontSize: 20 }}>🏖️</Text>
                        </View>
                            <View style={{ flex: 1, marginLeft: 14 }}>
                                <View style={styles.cardTitleRow}>
                                    <Text style={styles.cardTitle}>Leave Policies & Quotas</Text>
                                    <View style={[styles.activeTag, { backgroundColor: '#f1f5f9' }]}>
                                        <Text style={[styles.activeTagText, { color: '#64748b' }]}>Planned</Text>
                                    </View>
                                </View>
                                <Text style={styles.cardSub}>
                                    Annual allocations, carry-forward caps, sandwich rules & notice days
                                </Text>
                            </View>
                            <Text style={styles.chevronIcon}>›</Text>
                        </View>
                </TouchableOpacity>

                {/* ========================================================
                    CARD 3: TASK ENGINE & ASSIGNEES (PLACEHOLDER)
                    ======================================================== */}
                <TouchableOpacity
                    style={styles.card}
                    onPress={() => Alert.alert('Coming Soon', 'Task Engine & Assignee limit configurations will be integrated in the next update.')}
                    activeOpacity={0.7}
                >
                    <View style={styles.cardHeader}>
                        <View style={[styles.cardIconBox, { backgroundColor: '#e0e7ff' }]}>
                            <Text style={{ fontSize: 20 }}>📋</Text>
                        </View>
                            <View style={{ flex: 1, marginLeft: 14 }}>
                                <View style={styles.cardTitleRow}>
                                    <Text style={styles.cardTitle}>Task Engine & Max Assignees</Text>
                                    <View style={[styles.activeTag, { backgroundColor: '#f1f5f9' }]}>
                                        <Text style={[styles.activeTagText, { color: '#64748b' }]}>Planned</Text>
                                    </View>
                                </View>
                                <Text style={styles.cardSub}>
                                    Max assignees per task, watchers, priority weights & task code prefix
                                </Text>
                            </View>
                            <Text style={styles.chevronIcon}>›</Text>
                        </View>
                </TouchableOpacity>

                {/* ========================================================
                    CARD 4: TIMESHEETS & WORKLOAD (PLACEHOLDER)
                    ======================================================== */}
                <TouchableOpacity
                    style={styles.card}
                    onPress={() => Alert.alert('Coming Soon', 'Timesheet & Workload threshold configurations will be integrated in the next update.')}
                    activeOpacity={0.7}
                >
                    <View style={styles.cardHeader}>
                        <View style={[styles.cardIconBox, { backgroundColor: '#f3e8ff' }]}>
                            <Text style={{ fontSize: 20 }}>📊</Text>
                        </View>
                            <View style={{ flex: 1, marginLeft: 14 }}>
                                <View style={styles.cardTitleRow}>
                                    <Text style={styles.cardTitle}>Timesheet & Capacity Monitoring</Text>
                                    <View style={[styles.activeTag, { backgroundColor: '#f1f5f9' }]}>
                                        <Text style={[styles.activeTagText, { color: '#64748b' }]}>Planned</Text>
                                    </View>
                                </View>
                                <Text style={styles.cardSub}>
                                    Weekly timesheet lock cutoff, daily hours limit & overload warning thresholds
                                </Text>
                            </View>
                            <Text style={styles.chevronIcon}>›</Text>
                        </View>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeContainer: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    headerBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f1f5f9',
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#09090b',
    },
    headerSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40,
    },
    card: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        marginBottom: 14,
        overflow: 'hidden',
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    cardIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#e0f2fe',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#09090b',
    },
    activeTag: {
        backgroundColor: '#dcfce7',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
    },
    activeTagText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#16a34a',
    },
    cardSub: {
        fontSize: 12,
        color: '#64748b',
        marginTop: 3,
        lineHeight: 16,
    },
    chevronIcon: {
        fontSize: 20,
        fontWeight: '600',
        color: '#94a3b8',
        marginLeft: 8,
    },
});
