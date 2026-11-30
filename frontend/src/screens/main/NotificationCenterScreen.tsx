import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

export interface NotificationItem {
    id: string;
    userId: string;
    type: string;
    title: string;
    body: string;
    targetScreen: string;
    targetParams: Record<string, any> | null;
    isRead: boolean;
    readAt: string | null;
    createdAt: string;
}

export default function NotificationCenterScreen({ navigation, route }: { navigation: any; route?: any }) {
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState<'all' | 'unread'>('all');

    const fetchNotifications = useCallback(async () => {
        try {
            setLoading(true);
            const res = await apiClient.get('/notifications');
            if (Array.isArray(res.data)) {
                setNotifications(res.data);
            }
        } catch {
            // Keep existing state if offline/mock
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchNotifications();
    }, [fetchNotifications]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchNotifications();
    };

    const unreadCount = useMemo(() => {
        return notifications.filter((n) => !n.isRead).length;
    }, [notifications]);

    const filteredNotifications = useMemo(() => {
        if (activeTab === 'unread') {
            return notifications.filter((n) => !n.isRead);
        }
        return notifications;
    }, [notifications, activeTab]);

    // Format relative time: e.g. "Just now", "25m ago", "2h ago", "1d ago"
    const formatTimeAgo = (dateStr: string) => {
        try {
            const diffMs = Date.now() - new Date(dateStr).getTime();
            const mins = Math.floor(diffMs / 60000);
            if (mins < 1) return 'Just now';
            if (mins < 60) return `${mins}m ago`;
            const hours = Math.floor(mins / 60);
            if (hours < 24) return `${hours}h ago`;
            const days = Math.floor(hours / 24);
            return `${days}d ago`;
        } catch {
            return 'Recent';
        }
    };

    const getNotificationBadgeInfo = (item: NotificationItem) => {
        const type = item.type;
        if (type.includes('LEAVE')) {
            return { icon: '🏖️', tag: 'Leave', color: '#16a34a', bg: '#f0fdf4' };
        }
        if (type.includes('TASK')) {
            return { icon: '📋', tag: 'Task', color: '#2563eb', bg: '#eff6ff' };
        }
        if (type.includes('TIME')) {
            return { icon: '⏱️', tag: 'Timesheet', color: '#d97706', bg: '#fffbeb' };
        }
        if (type.includes('TEAM') || type.includes('MONITORING')) {
            return { icon: '📊', tag: 'Monitoring', color: '#7c3aed', bg: '#f5f3ff' };
        }
        if (type.includes('HOLIDAY') || type.includes('BIRTHDAY') || type.includes('CELEBRATION')) {
            return { icon: '🎉', tag: 'Calendar', color: '#db2777', bg: '#fdf2f8' };
        }
        if (type.includes('PROJECT') || type.includes('MILESTONE')) {
            return { icon: '📁', tag: 'Project', color: '#0891b2', bg: '#ecfeff' };
        }
        return { icon: '🔔', tag: 'System', color: '#4b5563', bg: '#f3f4f6' };
    };

    // Card press handler: Mark as read, remove highlight, keep card, redirect
    const handleNotificationPress = async (item: NotificationItem) => {
        // 1. Immediately remove highlight in UI and decrement bell count
        if (!item.isRead) {
            setNotifications((prev) =>
                prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
            );

            // Notify parent/home screen if callback passed
            if (route?.params?.onUnreadChange) {
                route.params.onUnreadChange(Math.max(0, unreadCount - 1));
            }

            // Sync with backend asynchronously
            apiClient.patch(`/notifications/${item.id}/read`).catch(() => { });
        }

        // 2. Deep-link redirection based on Table 14
        const screen = item.targetScreen;
        const params = item.targetParams || {};

        if (screen === 'EditLeaveRequest') {
            navigation.navigate('EditLeaveRequest', {
                leaveId: params.leaveId,
            });
        } else if (screen === 'LeaveDetail') {
            navigation.navigate('LeaveDetail', {
                leave: { id: params.leaveId || 'leave-1' },
                mode: params.mode || 'view',
            });
        } else if (screen === 'TaskDetail') {
            navigation.navigate('TaskDetail', {
                task: { id: params.taskId || 'task-1', title: item.title },
                taskId: params.taskId || 'task-1',
            });
        } else if (screen === 'Timesheet') {
            navigation.navigate('Timesheet');
        } else if (screen === 'TeamMonitoring') {
            navigation.navigate('TeamMonitoring');
        } else if (screen === 'ProjectDetail') {
            navigation.navigate('ProjectDetail', {
                projectId: params.projectId || 'PRJ014',
                initialTab: params.tab || 'timeline',
            });
        } else if (screen === 'CompanyCalendar') {
            navigation.navigate('CompanyCalendar');
        } else if (screen === 'AdminDashboard') {
            navigation.navigate('AdminDashboard', {
                tab: params.tab || 'approvals',
            });
        } else if (screen) {
            try {
                navigation.navigate(screen, params);
            } catch {
                // fall back
            }
        }
    };

    // Mark all as read
    const handleMarkAllAsRead = async () => {
        if (unreadCount === 0) return;
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        if (route?.params?.onUnreadChange) {
            route.params.onUnreadChange(0);
        }
        try {
            await apiClient.patch('/notifications/read-all');
        } catch {
            // fail silently
        }
    };

    return (
        <SafeAreaView className="flex-1" style={{ backgroundColor: colors.background }}>
            {/* Header */}
            <View className="flex-row items-center justify-between px-4 py-3 border-b" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                <View className="flex-row items-center">
                    <TouchableOpacity
                        className="mr-3 py-[5px] px-[9px] rounded-md bg-[#f4f4f5]"
                        onPress={() => navigation.goBack()}
                        activeOpacity={0.7}
                    >
                        <Text className="text-[14px] font-semibold text-[#18181b]">‹ Back</Text>
                    </TouchableOpacity>
                    <View>
                        <Text className="text-[18px] font-bold text-[#09090b]">Notifications</Text>
                        <Text className="text-[12px] text-[#71717a] mt-[1px]">
                            {unreadCount > 0 ? `${unreadCount} unread update${unreadCount > 1 ? 's' : ''}` : 'All caught up'}
                        </Text>
                    </View>
                </View>

                    <View className="flex-row items-center gap-2">
                        {unreadCount > 0 && (
                            <TouchableOpacity
                                className="py-[6px] px-[10px] rounded-md bg-[#eff6ff]"
                                onPress={handleMarkAllAsRead}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[12px] font-bold text-[#2563eb]">Mark all read</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            className="py-[6px] px-[9px] rounded-md bg-[#f4f4f5] items-center justify-center"
                            onPress={() => navigation.navigate('NotificationSettings')}
                            activeOpacity={0.7}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            <Text className="text-[14px]">⚙️</Text>
                        </TouchableOpacity>
                    </View>
            </View>

            {/* Filter Tabs */}
            <View className="flex-row bg-[#f4f4f5] mx-4 mt-3 mb-1 rounded-lg p-1">
                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'all' && styles.tabBtnActive]}
                    onPress={() => setActiveTab('all')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>
                        All ({notifications.length})
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tabBtn, activeTab === 'unread' && styles.tabBtnActive]}
                    onPress={() => setActiveTab('unread')}
                    activeOpacity={0.7}
                >
                    <Text style={[styles.tabText, activeTab === 'unread' && styles.tabTextActive]}>
                        Unread ({unreadCount})
                    </Text>
                </TouchableOpacity>
            </View>

            {/* Notifications List */}
            <ScrollView
                className="flex-1"
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563eb" />
                }
                showsVerticalScrollIndicator={false}
            >
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 40 }} />
                ) : filteredNotifications.length === 0 ? (
                    <View className="p-8 items-center rounded-xl border mt-[30px]" style={{ backgroundColor: colors.surface, borderColor: colors.border }}>
                        <Text className="text-[36px] mb-2">🔔</Text>
                        <Text className="text-[16px] font-bold text-[#09090b] mb-1">
                            {activeTab === 'unread' ? 'No Unread Notifications' : 'No Notifications'}
                        </Text>
                        <Text className="text-[13px] text-[#71717a] text-center">
                            {activeTab === 'unread'
                                ? 'All system alerts and task updates have been viewed.'
                                : 'You have no notifications in your inbox.'}
                        </Text>
                    </View>
                ) : (
                    filteredNotifications.map((item) => {
                        const badge = getNotificationBadgeInfo(item);
                        const isUnread = !item.isRead;

                        return (
                            <TouchableOpacity
                                key={item.id}
                                style={[
                                    styles.notificationCard,
                                    isUnread ? styles.unreadCard : styles.readCard,
                                ]}
                                onPress={() => handleNotificationPress(item)}
                                activeOpacity={0.8}
                            >
                                <View className="flex-row items-start">
                                    <View className="w-9 h-9 rounded-[18px] bg-[#f4f4f5] items-center justify-center">
                                        <Text className="text-[17px]">{badge.icon}</Text>
                                    </View>

                                    <View style={{ flex: 1, marginLeft: 10 }}>
                                        <View className="flex-row items-center justify-between mb-[3px]">
                                            <View style={[styles.typePill, { backgroundColor: badge.bg }]}>
                                                <Text style={[styles.typePillText, { color: badge.color }]}>
                                                    {badge.tag}
                                                </Text>
                                            </View>
                                            <Text className="text-[11px] text-[#71717a]">{formatTimeAgo(item.createdAt)}</Text>
                                        </View>

                                        <Text
                                            style={[
                                                styles.cardTitle,
                                                isUnread ? styles.unreadTitle : styles.readTitle,
                                            ]}
                                        >
                                            {item.title}
                                        </Text>
                                    </View>

                                    {/* Unread dot indicator */}
                                    {isUnread && <View className="w-2 h-2 rounded bg-[#2563eb] ml-2 mt-1" />}
                                </View>

                                <Text
                                    style={[
                                        styles.cardBody,
                                        isUnread ? styles.unreadBody : styles.readBody,
                                    ]}
                                >
                                    {item.body}
                                </Text>

                                <View className="flex-row justify-end mt-2 pt-[6px] border-t" style={{ borderTopColor: 'rgba(0,0,0,0.04)' }}>
                                    <Text className="text-[11px] font-semibold text-[#2563eb]">
                                        Opens {item.targetScreen} →
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        );
                    })
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backBtn: {
        marginRight: 12,
        paddingVertical: 5,
        paddingHorizontal: 9,
        borderRadius: 6,
        backgroundColor: '#f4f4f5',
    },
    backBtnText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#18181b',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#09090b',
    },
    headerSub: {
        fontSize: 12,
        color: '#71717a',
        marginTop: 1,
    },
    markAllBtn: {
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 6,
        backgroundColor: '#eff6ff',
    },
    markAllText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#2563eb',
    },
    tabsRow: {
        flexDirection: 'row',
        backgroundColor: '#f4f4f5',
        marginHorizontal: 16,
        marginTop: 12,
        marginBottom: 4,
        borderRadius: 8,
        padding: 4,
    },
    tabBtn: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        borderRadius: 6,
    },
    tabBtnActive: {
        backgroundColor: '#ffffff',
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowOffset: { width: 0, height: 1 },
        shadowRadius: 2,
        elevation: 1,
    },
    tabText: {
        fontSize: 12,
        fontWeight: '500',
        color: '#71717a',
    },
    tabTextActive: {
        fontWeight: '700',
        color: '#09090b',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        paddingBottom: 40,
    },
    notificationCard: {
        borderRadius: 12,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
    },
    // Distinct Unread Highlight
    unreadCard: {
        backgroundColor: '#f8faff',
        borderColor: '#bfdbfe',
        borderLeftWidth: 4,
        borderLeftColor: '#2563eb',
    },
    // Read Neutral State
    readCard: {
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderLeftWidth: 1,
        borderLeftColor: colors.border,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    iconCircle: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#f4f4f5',
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconEmoji: {
        fontSize: 17,
    },
    topRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 3,
    },
    typePill: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    typePillText: {
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
    },
    timeText: {
        fontSize: 11,
        color: '#71717a',
    },
    cardTitle: {
        fontSize: 14,
        lineHeight: 19,
    },
    unreadTitle: {
        fontWeight: '700',
        color: '#0f172a',
    },
    readTitle: {
        fontWeight: '500',
        color: '#334155',
    },
    unreadDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#2563eb',
        marginLeft: 8,
        marginTop: 4,
    },
    cardBody: {
        fontSize: 13,
        lineHeight: 18,
        marginTop: 6,
        paddingLeft: 46,
    },
    unreadBody: {
        color: '#334155',
    },
    readBody: {
        color: '#64748b',
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginTop: 8,
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: 'rgba(0,0,0,0.04)',
    },
    targetHint: {
        fontSize: 11,
        fontWeight: '600',
        color: '#2563eb',
    },
    emptyCard: {
        padding: 32,
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        marginTop: 30,
    },
    emptyIcon: {
        fontSize: 36,
        marginBottom: 8,
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#09090b',
        marginBottom: 4,
    },
    emptySub: {
        fontSize: 13,
        color: '#71717a',
        textAlign: 'center',
    },
});