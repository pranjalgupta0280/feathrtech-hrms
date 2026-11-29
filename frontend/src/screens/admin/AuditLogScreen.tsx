// frontend/src/screens/admin/AuditLogScreen.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    FlatList,
    ActivityIndicator,
    RefreshControl,
    LayoutAnimation,
    Platform,
    UIManager,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

export type AuditCategory =
    | 'ALL'
    | 'TASK'
    | 'ATTENDANCE'
    | 'TIMESHEET'
    | 'PROJECT'
    | 'SETTINGS'
    | 'LEAVE'
    | 'USER';

export interface AuditItem {
    id: string;
    companyId: string | null;
    userId: string | null;
    userName: string;
    userEmail: string | null;
    userRole: string | null;
    category: AuditCategory;
    action: string;
    entityType: string;
    entityId: string | null;
    summary: string;
    details: any | null;
    severity: 'INFO' | 'WARNING' | 'CRITICAL';
    createdAt: string;
}

const CATEGORIES: { key: AuditCategory; label: string; icon: string }[] = [
    { key: 'ALL', label: 'All', icon: '📋' },
    { key: 'TASK', label: 'Tasks', icon: '✅' },
    { key: 'SETTINGS', label: 'Settings', icon: '⚙️' },
    { key: 'PROJECT', label: 'Projects', icon: '📁' },
    { key: 'ATTENDANCE', label: 'Attendance', icon: '⏱️' },
    { key: 'TIMESHEET', label: 'Timesheets', icon: '📊' },
    { key: 'LEAVE', label: 'Leaves', icon: '🏖️' },
    { key: 'USER', label: 'Users', icon: '👤' },
];

export default function AuditLogScreen({ navigation }: { navigation: any }) {
    const [selectedCategory, setSelectedCategory] = useState<AuditCategory>('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedSeverity, setSelectedSeverity] = useState<string>('ALL');
    const [logs, setLogs] = useState<AuditItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
    const [expandedLogIds, setExpandedLogIds] = useState<Record<string, boolean>>({});

    const fetchAuditLogs = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true);
            else setLoading(true);

            const params: any = {
                page: 1,
                limit: 100,
            };
            if (selectedCategory !== 'ALL') params.category = selectedCategory;
            if (selectedSeverity !== 'ALL') params.severity = selectedSeverity;
            if (searchQuery.trim()) params.search = searchQuery.trim();

            const res = await apiClient.get('/audit/logs', { params });
            if (res.data) {
                setLogs(res.data.logs || []);
                if (res.data.categoryCounts) {
                    setCategoryCounts(res.data.categoryCounts);
                }
            }
        } catch (error) {
            console.error('Failed to load audit logs:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [selectedCategory, selectedSeverity, searchQuery]);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchAuditLogs();
        }, 200);
        return () => clearTimeout(timer);
    }, [fetchAuditLogs]);

    const toggleExpand = (id: string) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setExpandedLogIds((prev) => ({
            ...prev,
            [id]: !prev[id],
        }));
    };

    const formatTimestamp = (dateStr: string) => {
        try {
            const date = new Date(dateStr);
            const now = new Date();
            const diffMs = now.getTime() - date.getTime();
            const diffMins = Math.floor(diffMs / (60 * 1000));
            const diffHours = Math.floor(diffMs / (3600 * 1000));

            if (diffMins < 1) return 'Just now';
            if (diffMins < 60) return `${diffMins}m ago`;
            if (diffHours < 24) return `${diffHours}h ago`;

            return date.toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
            });
        } catch {
            return dateStr;
        }
    };

    const getCategoryStyles = (category: AuditCategory) => {
        switch (category) {
            case 'TASK':
                return { badgeBg: 'bg-blue-50', badgeBorder: 'border-blue-200', text: 'text-blue-700', label: 'TASK' };
            case 'SETTINGS':
                return { badgeBg: 'bg-rose-50', badgeBorder: 'border-rose-200', text: 'text-rose-700', label: 'SETTINGS' };
            case 'PROJECT':
                return { badgeBg: 'bg-indigo-50', badgeBorder: 'border-indigo-200', text: 'text-indigo-700', label: 'PROJECT' };
            case 'ATTENDANCE':
                return { badgeBg: 'bg-amber-50', badgeBorder: 'border-amber-200', text: 'text-amber-700', label: 'ATTENDANCE' };
            case 'TIMESHEET':
                return { badgeBg: 'bg-purple-50', badgeBorder: 'border-purple-200', text: 'text-purple-700', label: 'TIMESHEET' };
            case 'LEAVE':
                return { badgeBg: 'bg-emerald-50', badgeBorder: 'border-emerald-200', text: 'text-emerald-700', label: 'LEAVE' };
            case 'USER':
                return { badgeBg: 'bg-cyan-50', badgeBorder: 'border-cyan-200', text: 'text-cyan-700', label: 'USER' };
            default:
                return { badgeBg: 'bg-zinc-100', badgeBorder: 'border-zinc-200', text: 'text-zinc-700', label: category };
        }
    };

    const renderAuditCard = ({ item }: { item: AuditItem }) => {
        const catStyle = getCategoryStyles(item.category);
        const isExpanded = !!expandedLogIds[item.id];
        const hasDetails = item.details && Object.keys(item.details).length > 0;

        return (
            <View className="mb-[10px] p-[14px] bg-white rounded-[14px] border border-[#e4e4e7] shadow-sm">
                {/* Header row: Category Pill + Severity + Timestamp */}
                <View className="flex-row items-center justify-between mb-[8px]">
                    <View className="flex-row items-center gap-[6px]">
                        <View className={`px-[8px] py-[3px] rounded-[6px] border ${catStyle.badgeBg} ${catStyle.badgeBorder}`}>
                            <Text className={`text-[10px] font-extrabold tracking-wider ${catStyle.text}`}>
                                {catStyle.label}
                            </Text>
                        </View>

                        {item.severity === 'CRITICAL' && (
                            <View className="px-[6px] py-[2px] rounded-[4px] bg-red-100 border border-red-200">
                                <Text className="text-[9px] font-extrabold text-red-700">CRITICAL</Text>
                            </View>
                        )}

                        {item.severity === 'WARNING' && (
                            <View className="px-[6px] py-[2px] rounded-[4px] bg-amber-100 border border-amber-200">
                                <Text className="text-[9px] font-extrabold text-amber-800">WARNING</Text>
                            </View>
                        )}
                    </View>

                    <Text className="text-[11px] font-medium text-[#71717a]">
                        {formatTimestamp(item.createdAt)}
                    </Text>
                </View>

                {/* Summary Description */}
                <Text className="text-[13px] font-bold text-[#09090b] leading-[18px]">
                    {item.summary}
                </Text>

                {/* Actor / User Information Row */}
                <View className="flex-row items-center justify-between mt-[10px] pt-[8px] border-t border-[#f4f4f5]">
                    <View className="flex-row items-center flex-1 mr-[8px]">
                        <View className="w-[24px] h-[24px] rounded-full bg-[#f4f4f5] items-center justify-center mr-[6px] border border-[#e4e4e7]">
                            <Text className="text-[10px] font-extrabold text-[#52525b]">
                                {item.userName?.slice(0, 1).toUpperCase() || 'U'}
                            </Text>
                        </View>
                        <View className="flex-1">
                            <Text className="text-[11px] font-bold text-[#27272a]" numberOfLines={1}>
                                {item.userName}
                            </Text>
                            <Text className="text-[10px] text-[#71717a]" numberOfLines={1}>
                                {item.userRole || 'Staff Member'}
                            </Text>
                        </View>
                    </View>

                    {hasDetails && (
                        <TouchableOpacity
                            className="flex-row items-center px-[8px] py-[4px] rounded-[6px] bg-[#f8fafc] border border-[#e2e8f0]"
                            onPress={() => toggleExpand(item.id)}
                            activeOpacity={0.7}
                        >
                            <Text className="text-[10px] font-bold text-[#2563eb] mr-[3px]">
                                {isExpanded ? 'Hide Details' : 'Details'}
                            </Text>
                            <Text className="text-[9px] text-[#2563eb]">
                                {isExpanded ? '▲' : '▼'}
                            </Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* Expanded Details Diff / Metadata */}
                {isExpanded && hasDetails && (
                    <View className="mt-[10px] p-[10px] rounded-[8px] bg-[#fafafa] border border-[#f1f5f9]">
                        <Text className="text-[10px] font-extrabold text-[#71717a] mb-[6px] tracking-wider uppercase">
                            State Change Diff & Metadata
                        </Text>
                        {Object.entries(item.details).map(([key, val]) => (
                            <View key={key} className="flex-row justify-between py-[3px] border-b border-[#f4f4f5]">
                                <Text className="text-[11px] font-semibold text-[#52525b]">{key}:</Text>
                                <Text className="text-[11px] font-bold text-[#09090b] text-right flex-1 ml-[8px]">
                                    {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                                </Text>
                            </View>
                        ))}
                    </View>
                )}
            </View>
        );
    };

    return (
        <SafeAreaView className="flex-1 bg-[#f4f4f5]" style={{ backgroundColor: colors.background }}>
            {/* Top Navigation Header */}
            <View className="px-[16px] pt-[8px] pb-[12px] bg-white border-b border-[#e4e4e7]">
                <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-[10px]">
                        <TouchableOpacity
                            className="w-[36px] h-[36px] rounded-full bg-[#f4f4f5] items-center justify-center"
                            onPress={() => navigation?.goBack()}
                            activeOpacity={0.7}
                        >
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M19 12H5M12 19l-7-7 7-7" />
                            </Svg>
                        </TouchableOpacity>

                        <View>
                            <Text className="text-[17px] font-extrabold text-[#09090b]">
                                Audit Trail & Logs
                            </Text>
                            <Text className="text-[11px] font-medium text-[#71717a]">
                                Enterprise state, project & settings activity
                            </Text>
                        </View>
                    </View>

                    <View className="flex-row items-center gap-[8px]">
                        <TouchableOpacity
                            className="w-[36px] h-[36px] rounded-full bg-[#f4f4f5] items-center justify-center border border-[#e4e4e7]"
                            onPress={() => navigation?.navigate('AuditSettings')}
                            activeOpacity={0.7}
                        >
                            <Text className="text-[15px]">⚙️</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            className="w-[36px] h-[36px] rounded-full bg-[#f4f4f5] items-center justify-center border border-[#e4e4e7]"
                            onPress={() => fetchAuditLogs(true)}
                            activeOpacity={0.7}
                        >
                            <Text className="text-[14px]">🔄</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Search Bar */}
                <View className="mt-[12px] flex-row items-center bg-[#f8fafc] border border-[#e2e8f0] rounded-[10px] px-[12px] py-[8px]">
                    <Text className="mr-[8px] text-[13px]">🔍</Text>
                    <TextInput
                        className="flex-1 text-[13px] text-[#09090b]"
                        placeholder="Search logs by user, task code, action..."
                        placeholderTextColor="#9ca3af"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        clearButtonMode="while-editing"
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <Text className="text-[12px] font-bold text-[#71717a] ml-[4px]">✕</Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* Category Horizontal Filter Tabs */}
                <FlatList
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    className="mt-[12px]"
                    contentContainerClassName="gap-[6px] pr-[16px]"
                    data={CATEGORIES}
                    keyExtractor={(item) => item.key}
                    renderItem={({ item }) => {
                        const isSelected = selectedCategory === item.key;
                        const count = categoryCounts[item.key];

                        return (
                            <TouchableOpacity
                                className={`flex-row items-center px-[12px] py-[6px] rounded-full border ${
                                    isSelected
                                        ? 'bg-[#09090b] border-[#09090b]'
                                        : 'bg-[#f4f4f5] border-[#e4e4e7]'
                                }`}
                                onPress={() => setSelectedCategory(item.key)}
                                activeOpacity={0.7}
                            >
                                <Text className="text-[12px] mr-[4px]">{item.icon}</Text>
                                <Text
                                    className={`text-[12px] font-bold ${
                                        isSelected ? 'text-white' : 'text-[#52525b]'
                                    }`}
                                >
                                    {item.label}
                                </Text>
                                {count !== undefined && count > 0 && (
                                    <View
                                        className={`ml-[6px] px-[6px] py-[1px] rounded-full ${
                                            isSelected ? 'bg-white/20' : 'bg-[#e4e4e7]'
                                        }`}
                                    >
                                        <Text
                                            className={`text-[10px] font-extrabold ${
                                                isSelected ? 'text-white' : 'text-[#3f3f46]'
                                            }`}
                                        >
                                            {count}
                                        </Text>
                                    </View>
                                )}
                            </TouchableOpacity>
                        );
                    }}
                />
            </View>

            {/* Main Log List */}
            {loading ? (
                <View className="flex-1 items-center justify-center p-[40px]">
                    <ActivityIndicator size="large" color="#09090b" />
                    <Text className="text-[13px] text-[#71717a] mt-[10px]">
                        Loading audit trail records...
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={logs}
                    keyExtractor={(item) => item.id}
                    renderItem={renderAuditCard}
                    contentContainerClassName="p-[16px] pb-[40px]"
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => fetchAuditLogs(true)}
                            tintColor="#09090b"
                        />
                    }
                    ListEmptyComponent={
                        <View className="items-center justify-center p-[40px] bg-white rounded-[16px] border border-[#e4e4e7] mt-[20px]">
                            <Text className="text-[32px] mb-[10px]">📋</Text>
                            <Text className="text-[15px] font-extrabold text-[#09090b]">
                                No Audit Records Found
                            </Text>
                            <Text className="text-[12px] text-[#71717a] text-center mt-[4px] leading-[18px]">
                                {searchQuery.trim()
                                    ? `No logs match "${searchQuery}". Try clearing search.`
                                    : `No activity has been logged for category "${selectedCategory}" yet.`}
                            </Text>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
}
