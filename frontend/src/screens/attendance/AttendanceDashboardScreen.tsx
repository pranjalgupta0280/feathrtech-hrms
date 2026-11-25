import React, { useState, useEffect, useCallback } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    ScrollView,
    SafeAreaView,
    TextInput,
    Alert,
    Modal,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import apiClient from '../../api/client';

export default function AttendanceDashboardScreen({ navigation }: { navigation: any }) {
    const [loading, setLoading] = useState<boolean>(true);
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());
    const [activeFilter, setActiveFilter] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [dashboardData, setDashboardData] = useState<{
        total: number;
        counts: {
            all: number;
            present: number;
            late: number;
            absent: number;
            night_shift: number;
            completed: number;
            auto_checked_out: number;
        };
        staff: any[];
    }>({
        total: 0,
        counts: {
            all: 0,
            present: 0,
            late: 0,
            absent: 0,
            night_shift: 0,
            completed: 0,
            auto_checked_out: 0,
        },
        staff: [],
    });

    // Action sheet state
    const [selectedStaff, setSelectedStaff] = useState<any | null>(null);
    const [actionLoading, setActionLoading] = useState<boolean>(false);

    const dateStr = selectedDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const fetchDashboard = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiClient.get(`/attendance/dashboard?date=${dateStr}&filter=${activeFilter}`);
            if (res.data) {
                setDashboardData(res.data);
            }
        } catch {
            // Keep UI resilient
        } finally {
            setLoading(false);
        }
    }, [dateStr, activeFilter]);

    useEffect(() => {
        fetchDashboard();
    }, [fetchDashboard]);

    const handlePrevDay = () => {
        setSelectedDate((prev) => new Date(prev.getTime() - 86400000));
    };

    const handleNextDay = () => {
        const next = new Date(selectedDate.getTime() + 86400000);
        if (next <= new Date()) {
            setSelectedDate(next);
        }
    };

    const handleAction = async (action: string) => {
        if (!selectedStaff) return;
        setActionLoading(true);
        try {
            if (selectedStaff.attendanceId) {
                await apiClient.patch(`/attendance/${selectedStaff.attendanceId}/action`, { action });
            } else {
                if (action === 'mark_absent') {
                    await apiClient.post('/attendance/mark-absent', {
                        userId: selectedStaff.id,
                        date: dateStr,
                    });
                } else if (action === 'mark_present') {
                    await apiClient.post('/attendance/manual-mark', {
                        userId: selectedStaff.id,
                        date: dateStr,
                        checkInTime: '09:00',
                    });
                }
            }
            setSelectedStaff(null);
            fetchDashboard();
        } catch (err: any) {
            Alert.alert('Action Failed', err.response?.data?.message || 'Could not perform action');
        } finally {
            setActionLoading(false);
        }
    };

    const filteredStaff = dashboardData.staff.filter((s) =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const filterPills = [
        { id: 'all', label: 'All', count: dashboardData.counts.all },
        { id: 'present', label: 'Present', count: dashboardData.counts.present },
        { id: 'late', label: 'Late', count: dashboardData.counts.late },
        { id: 'completed', label: 'Done', count: dashboardData.counts.completed },
        { id: 'absent', label: 'Absent', count: dashboardData.counts.absent },
        { id: 'night_shift', label: 'Night', count: dashboardData.counts.night_shift },
    ];

    const getStatusStyle = (status: string) => {
        switch (status) {
            case 'Present':
            case 'Completed':
                return { bg: '#dcfce7', text: '#16a34a' };
            case 'Late':
                return { bg: '#fef3c7', text: '#d97706' };
            case 'Absent':
                return { bg: '#fee2e2', text: '#dc2626' };
            case 'AutoCheckedOut':
                return { bg: '#f3e8ff', text: '#9333ea' };
            default:
                return { bg: '#f1f5f9', text: '#64748b' };
        }
    };

    return (
        <SafeAreaView style={styles.safeContainer}>
            {/* 1. HEADER */}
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
                <Text style={styles.headerTitle}>Team Attendance Roster</Text>
                <View style={{ width: 36 }} />
            </View>

            {/* 2. DATE SELECTOR */}
            <View style={styles.dateSelectorRow}>
                <TouchableOpacity style={styles.dateNavBtn} onPress={handlePrevDay}>
                    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>
                <Text style={styles.dateTitleText}>
                    {selectedDate.toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                    })}
                </Text>
                <TouchableOpacity
                    style={[styles.dateNavBtn, dateStr === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) && { opacity: 0.3 }]}
                    onPress={handleNextDay}
                    disabled={dateStr === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}
                >
                    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </Svg>
                </TouchableOpacity>
            </View>

            {/* 3. FILTER PILLS */}
            <View style={styles.filtersScroll}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPillsContainer}>
                    {filterPills.map((pill) => {
                        const isActive = activeFilter === pill.id;
                        return (
                            <TouchableOpacity
                                key={pill.id}
                                style={[styles.filterPill, isActive && styles.filterPillActive]}
                                onPress={() => setActiveFilter(pill.id)}
                            >
                                <Text style={[styles.filterPillText, isActive && styles.filterPillTextActive]}>
                                    {pill.label} ({pill.count})
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {/* 4. SEARCH INPUT */}
            <View style={styles.searchContainer}>
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth={2}>
                    <Path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </Svg>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search staff by name..."
                    placeholderTextColor="#94a3b8"
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
            </View>

            {/* 5. STAFF LIST */}
            {loading ? (
                <View style={styles.loaderCenter}>
                    <ActivityIndicator size="large" color="#0284c7" />
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.staffListContent}>
                    {filteredStaff.length === 0 ? (
                        <View style={styles.emptyBox}>
                            <Text style={styles.emptyText}>No staff members found for this filter</Text>
                        </View>
                    ) : (
                        filteredStaff.map((item) => {
                            const statusColor = getStatusStyle(item.status);
                            const roleName = item.roles?.[0]?.name || 'Employee';

                            return (
                                <View key={item.id} style={styles.staffCard}>
                                    <View style={styles.staffLeft}>
                                        <View style={styles.avatarCircle}>
                                            <Text style={styles.avatarText}>
                                                {item.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase()}
                                            </Text>
                                        </View>
                                        <View style={{ flex: 1, marginLeft: 12 }}>
                                            <Text style={styles.staffName}>{item.name}</Text>
                                            <Text style={styles.staffRole}>{roleName}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.staffRight}>
                                        <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
                                            <Text style={[styles.statusBadgeText, { color: statusColor.text }]}>
                                                {item.status}
                                            </Text>
                                        </View>

                                        <TouchableOpacity
                                            style={styles.actionMenuBtn}
                                            onPress={() => setSelectedStaff(item)}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        >
                                            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2}>
                                                <Path strokeLinecap="round" strokeLinejoin="round" d="M12 5v.01M12 12v.01M12 19v.01" />
                                            </Svg>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            );
                        })
                    )}
                </ScrollView>
            )}

            {/* 6. ADMIN ACTION BOTTOM SHEET MODAL */}
            <Modal visible={!!selectedStaff} transparent animationType="slide">
                <View style={styles.sheetBackdrop}>
                    <View style={styles.sheetContainer}>
                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>{selectedStaff?.name}</Text>
                            <TouchableOpacity onPress={() => setSelectedStaff(null)}>
                                <Text style={styles.sheetClose}>Close</Text>
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.sheetSub}>Select administrative override action:</Text>

                        {actionLoading ? (
                            <View style={{ paddingVertical: 20 }}>
                                <ActivityIndicator size="small" color="#0284c7" />
                            </View>
                        ) : (
                            <View style={styles.actionButtonsCol}>
                                {selectedStaff?.isLate && (
                                    <TouchableOpacity style={styles.sheetActionBtn} onPress={() => handleAction('override_late')}>
                                        <Text style={styles.sheetActionText}>Override Late Status</Text>
                                    </TouchableOpacity>
                                )}

                                <TouchableOpacity style={styles.sheetActionBtn} onPress={() => handleAction('mark_present')}>
                                    <Text style={styles.sheetActionText}>Force Mark Present</Text>
                                </TouchableOpacity>

                                <TouchableOpacity style={styles.sheetActionBtn} onPress={() => handleAction('mark_absent')}>
                                    <Text style={[styles.sheetActionText, { color: '#dc2626' }]}>Mark Absent</Text>
                                </TouchableOpacity>

                                <TouchableOpacity style={styles.sheetActionBtn} onPress={() => handleAction('toggle_night')}>
                                    <Text style={styles.sheetActionText}>Toggle Night Shift</Text>
                                </TouchableOpacity>

                                {selectedStaff?.attendanceId && (
                                    <TouchableOpacity style={[styles.sheetActionBtn, { borderBottomWidth: 0 }]} onPress={() => handleAction('delete')}>
                                        <Text style={[styles.sheetActionText, { color: '#dc2626' }]}>Delete Record</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}
                    </View>
                </View>
            </Modal>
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
        justifyContent: 'space-between',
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
    dateSelectorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    dateNavBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#f8fafc',
        alignItems: 'center',
        justifyContent: 'center',
    },
    dateTitleText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
    },
    filtersScroll: {
        backgroundColor: '#ffffff',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    filterPillsContainer: {
        paddingHorizontal: 16,
        gap: 8,
    },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        backgroundColor: '#f1f5f9',
    },
    filterPillActive: {
        backgroundColor: '#0284c7',
    },
    filterPillText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b',
    },
    filterPillTextActive: {
        color: '#ffffff',
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        marginHorizontal: 16,
        marginVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        height: 40,
    },
    searchInput: {
        flex: 1,
        marginLeft: 8,
        fontSize: 13,
        color: '#09090b',
    },
    staffListContent: {
        paddingHorizontal: 16,
        paddingBottom: 40,
    },
    loaderCenter: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyBox: {
        paddingVertical: 40,
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 13,
        color: '#94a3b8',
    },
    staffCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        borderRadius: 12,
        padding: 14,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    staffLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    avatarCircle: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#e0f2fe',
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0284c7',
    },
    staffName: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
    },
    staffRole: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    staffRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    statusBadge: {
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 10,
    },
    statusBadgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    actionMenuBtn: {
        padding: 4,
    },
    sheetBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    sheetContainer: {
        backgroundColor: '#ffffff',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 20,
        paddingBottom: 36,
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    sheetTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: '#09090b',
    },
    sheetClose: {
        fontSize: 14,
        fontWeight: '600',
        color: '#0284c7',
    },
    sheetSub: {
        fontSize: 12,
        color: '#64748b',
        marginBottom: 16,
    },
    actionButtonsCol: {
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        overflow: 'hidden',
    },
    sheetActionBtn: {
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    sheetActionText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1e293b',
    },
});
