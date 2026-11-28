import React, { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import apiClient from '../../api/client';

type LeaveType = {
    id: string;
    name: string;
    code: string;
    entitlement?: number | string;
    defaultQuota?: number | string;
    accrual?: string;
    isPaid?: boolean;
    isActive?: boolean;
};

type Props = {
    navigation: any;
    route?: any;
};

type TabName = 'create' | 'edit';

    export default function LeaveTypeManagementScreen({ navigation, route }: Props) {
        const [activeTab, setActiveTab] = useState<TabName>(route?.params?.initialTab || 'edit');
        const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
        const [loading, setLoading] = useState(false);
        const [refreshing, setRefreshing] = useState(false);
        const [error, setError] = useState('');

        React.useEffect(() => {
            if (route?.params?.initialTab) {
                setActiveTab(route.params.initialTab);
            }
        }, [route?.params?.initialTab]);

        const fetchLeaveTypes = useCallback(async (isRefresh = false) => {
            try {
                if (isRefresh) {
                    setRefreshing(true);
                } else {
                    setLoading(true);
                }

                setError('');
                const response = await apiClient.get('/leaves/types');
                const data = response.data;

                // The current GET /leaves/types controller returns an array.
                // These fallbacks also support APIs that wrap the array in an object.
                const list = Array.isArray(data)
                    ? data
                    : Array.isArray(data?.leaveTypes)
                        ? data.leaveTypes
                        : Array.isArray(data?.data)
                            ? data.data
                            : null;

                if (!list) {
                    throw new Error('Unexpected response while loading leave types.');
                }

                setLeaveTypes(list);
            } catch (err: any) {
                const message = err?.response?.data?.message
                    || err?.message
                    || 'Could not load leave types.';
                setError(Array.isArray(message) ? message.join(', ') : message);
            } finally {
                setLoading(false);
                setRefreshing(false);
            }
        }, []);

        // Refresh the list whenever the admin returns to this screen.
        // This ensures a newly created or edited type is reflected here.
        useFocusEffect(
            useCallback(() => {
                fetchLeaveTypes();
            }, [fetchLeaveTypes]),
        );

        const openCreateScreen = () => {
            navigation.navigate('EditLeaveType');
        };

        const openEditScreen = (leaveType: LeaveType) => {
            navigation.navigate('EditLeaveType', {
                leaveTypeId: leaveType.id,
            });
        };

        const renderCreateTab = () => (
            <View className="bg-[#ffffff] rounded-2xl border border-[#e2e8f0] p-5 items-center mt-1">
                <View className="w-[58px] h-[58px] rounded-[29px] bg-[#e0f2fe] items-center justify-center mb-[14px]">
                    <Text className="text-[#0284c7] text-[34px] leading-[38px] font-normal">＋</Text>
                </View>
                <Text className="text-[17px] font-extrabold text-[#0f172a]">Create a leave type</Text>
                <Text className="mt-2 text-[13px] leading-[19px] text-[#64748b] text-center">
                    Add a new leave policy such as Maternity Leave, Paternity Leave,
                    Bereavement Leave, or another company-specific leave category.
                </Text>

                <View className="mt-5 p-[14px] rounded-xl bg-[#f0f9ff] border border-[#bae6fd]" style={{ width: '100%' }}>
                    <Text className="text-[12px] font-extrabold text-[#0369a1] mb-[5px]">What you can configure</Text>
                    <Text className="text-[12px] leading-[18px] text-[#075985]">
                        Name and code, yearly entitlement, accrual frequency, paid or unpaid
                        status, carry-forward rules, documents, and notice period.
                    </Text>
                </View>

                <TouchableOpacity
                    className="mt-5 py-[14px] rounded-xl bg-[#0284c7] items-center" style={{ width: '100%' }}
                    onPress={openCreateScreen}
                    activeOpacity={0.85}
                >
                    <Text className="text-[#ffffff] text-[14px] font-extrabold">Create Leave Type</Text>
                </TouchableOpacity>
            </View>
        );

        const renderLeaveType = (item: LeaveType) => {
            const quota = item.entitlement ?? item.defaultQuota ?? 0;

            return (
                <TouchableOpacity
                    key={item.id}
                    className="flex-row items-center p-[14px] mb-[10px] rounded-xl border border-[#e2e8f0] bg-[#ffffff]"
                    onPress={() => openEditScreen(item)}
                    activeOpacity={0.8}
                >
                    <View className="w-12 h-12 rounded-xl bg-[#f1f5f9] items-center justify-center mr-3">
                        <Text className="text-[13px] font-extrabold text-[#334155]">{item.code}</Text>
                    </View>

                    <View className="flex-1">
                        <Text className="text-[14px] font-extrabold text-[#0f172a]">{item.name}</Text>
                        <Text className="mt-1 text-[12px] text-[#64748b]">
                            {quota} days/year{item.accrual ? ` · ${item.accrual}` : ''}
                        </Text>
                        <View className="flex-row items-center mt-[7px] gap-[6px]">
                            <View style={[styles.statusBadge, item.isPaid === false && styles.unpaidBadge]}>
                                <Text style={[styles.statusBadgeText, item.isPaid === false && styles.unpaidBadgeText]}>
                                    {item.isPaid === false ? 'Unpaid' : 'Paid'}
                                </Text>
                            </View>
                            {item.isActive === false && (
                                <View className="px-2 py-[3px] rounded-md bg-[#fee2e2]">
                                    <Text className="text-[#991b1b] text-[10px] font-extrabold">Inactive</Text>
                                </View>
                            )}
                        </View>
                    </View>

                    <Text className="ml-[10px] text-[#94a3b8] text-[28px] leading-[30px]">›</Text>
                </TouchableOpacity>
            );
        };

        const renderEditTab = () => (
            <View className="mt-1">
                <View className="flex-row items-center justify-between mb-3">
                    <View className="flex-1">
                        <Text className="text-[17px] font-extrabold text-[#0f172a]">Existing leave types</Text>
                        <Text className="mt-1 text-[12px] text-[#64748b]">
                            Select a leave type to view or edit its policy settings.
                        </Text>
                    </View>
                    <View className="min-w-[30px] h-[30px] rounded-[15px] px-2 bg-[#e0f2fe] items-center justify-center ml-[10px]">
                        <Text className="text-[#0369a1] text-[12px] font-extrabold">{leaveTypes.length}</Text>
                    </View>
                </View>

                {loading ? (
                    <View className="py-10 px-5 items-center justify-center bg-[#ffffff] rounded-xl border border-[#e2e8f0]">
                        <ActivityIndicator size="large" color="#0284c7" />
                        <Text className="mt-[10px] text-[12px] text-[#64748b] text-center leading-[18px]">Loading leave types...</Text>
                    </View>
                ) : error ? (
                    <View className="py-10 px-5 items-center justify-center bg-[#ffffff] rounded-xl border border-[#e2e8f0]">
                        <Text className="text-[13px] text-[#b91c1c] text-center leading-[19px]">{error}</Text>
                        <TouchableOpacity
                            className="mt-[14px] px-[18px] py-[10px] rounded-[9px] bg-[#e0f2fe]"
                            onPress={() => fetchLeaveTypes()}
                        >
                            <Text className="text-[#0369a1] text-[12px] font-extrabold">Try again</Text>
                        </TouchableOpacity>
                    </View>
                ) : leaveTypes.length === 0 ? (
                    <View className="py-10 px-5 items-center justify-center bg-[#ffffff] rounded-xl border border-[#e2e8f0]">
                        <Text className="text-[15px] font-extrabold text-[#0f172a]">No leave types found</Text>
                        <Text className="mt-[10px] text-[12px] text-[#64748b] text-center leading-[18px]">
                            Create your first leave type from the Create tab.
                        </Text>
                        <TouchableOpacity
                            className="mt-[14px] px-[18px] py-[10px] rounded-[9px] bg-[#e0f2fe]"
                            onPress={() => setActiveTab('create')}
                        >
                            <Text className="text-[#0369a1] text-[12px] font-extrabold">Go to Create</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    leaveTypes.map(renderLeaveType)
                )}
            </View>
        );

        return (
            <SafeAreaView className="flex-1 bg-[#f8fafc]">
                <View className="flex-row items-center px-4 pt-2 pb-[14px]">
                    <TouchableOpacity
                        className="w-9 h-9 items-center justify-center mr-2"
                        onPress={() => navigation.goBack()}
                        activeOpacity={0.7}
                    >
                        <Text className="text-[#0284c7] text-[32px] leading-[34px] font-normal">‹</Text>
                    </TouchableOpacity>
                    <View className="flex-1">
                        <Text className="text-[20px] font-extrabold text-[#0f172a]">Leave types</Text>
                        <Text className="mt-[2px] text-[12px] text-[#64748b] font-medium">Admin · Leave policy settings</Text>
                    </View>
                </View>

                <View className="flex-row mx-4 mb-[14px] p-1 bg-[#e2e8f0] rounded-xl">
                    <TouchableOpacity
                        style={[styles.tabButton, activeTab === 'create' && styles.activeTabButton]}
                        onPress={() => setActiveTab('create')}
                        activeOpacity={0.8}
                    >
                        <Text style={[styles.tabText, activeTab === 'create' && styles.activeTabText]}>
                            Create
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tabButton, activeTab === 'edit' && styles.activeTabButton]}
                        onPress={() => setActiveTab('edit')}
                        activeOpacity={0.8}
                    >
                        <Text style={[styles.tabText, activeTab === 'edit' && styles.activeTabText]}>
                            Edit existing
                        </Text>
                    </TouchableOpacity>
                </View>

                <ScrollView
                    className="flex-1"
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => fetchLeaveTypes(true)}
                            tintColor="#0284c7"
                        />
                    }
                >
                    {activeTab === 'create' ? renderCreateTab() : renderEditTab()}
                </ScrollView>
            </SafeAreaView>
        );
    }

    const styles = StyleSheet.create({
        safeArea: {
            flex: 1,
            backgroundColor: '#f8fafc',
        },
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 16,
            paddingTop: 8,
            paddingBottom: 14,
        },
        backButton: {
            width: 36,
            height: 36,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 8,
        },
        backArrow: {
            color: '#0284c7',
            fontSize: 32,
            lineHeight: 34,
            fontWeight: '400',
        },
        headerTextContainer: {
            flex: 1,
        },
        headerTitle: {
            fontSize: 20,
            fontWeight: '800',
            color: '#0f172a',
        },
        headerSubtitle: {
            marginTop: 2,
            fontSize: 12,
            color: '#64748b',
            fontWeight: '500',
        },
        tabs: {
            flexDirection: 'row',
            marginHorizontal: 16,
            marginBottom: 14,
            padding: 4,
            backgroundColor: '#e2e8f0',
            borderRadius: 12,
        },
        tabButton: {
            flex: 1,
            paddingVertical: 11,
            borderRadius: 9,
            alignItems: 'center',
            justifyContent: 'center',
        },
        activeTabButton: {
            backgroundColor: '#ffffff',
            shadowColor: '#0f172a',
            shadowOpacity: 0.08,
            shadowRadius: 4,
            shadowOffset: { width: 0, height: 1 },
            elevation: 2,
        },
        tabText: {
            fontSize: 13,
            fontWeight: '700',
            color: '#64748b',
        },
        activeTabText: {
            color: '#0284c7',
        },
        container: {
            flex: 1,
        },
        scrollContent: {
            paddingHorizontal: 16,
            paddingBottom: 32,
        },
        createPanel: {
            backgroundColor: '#ffffff',
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#e2e8f0',
            padding: 20,
            alignItems: 'center',
            marginTop: 4,
        },
        createIconCircle: {
            width: 58,
            height: 58,
            borderRadius: 29,
            backgroundColor: '#e0f2fe',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 14,
        },
        createIcon: {
            color: '#0284c7',
            fontSize: 34,
            lineHeight: 38,
            fontWeight: '400',
        },
        panelTitle: {
            fontSize: 17,
            fontWeight: '800',
            color: '#0f172a',
        },
        panelDescription: {
            marginTop: 8,
            fontSize: 13,
            lineHeight: 19,
            color: '#64748b',
            textAlign: 'center',
        },
        infoBox: {
            width: '100%',
            marginTop: 20,
            padding: 14,
            borderRadius: 12,
            backgroundColor: '#f0f9ff',
            borderWidth: 1,
            borderColor: '#bae6fd',
        },
        infoTitle: {
            fontSize: 12,
            fontWeight: '800',
            color: '#0369a1',
            marginBottom: 5,
        },
        infoText: {
            fontSize: 12,
            lineHeight: 18,
            color: '#075985',
        },
        primaryButton: {
            width: '100%',
            marginTop: 20,
            paddingVertical: 14,
            borderRadius: 12,
            backgroundColor: '#0284c7',
            alignItems: 'center',
        },
        primaryButtonText: {
            color: '#ffffff',
            fontSize: 14,
            fontWeight: '800',
        },
        listPanel: {
            marginTop: 4,
        },
        listHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
        },
        listHeaderText: {
            flex: 1,
        },
        listSubtitle: {
            marginTop: 4,
            fontSize: 12,
            color: '#64748b',
        },
        countBadge: {
            minWidth: 30,
            height: 30,
            borderRadius: 15,
            paddingHorizontal: 8,
            backgroundColor: '#e0f2fe',
            alignItems: 'center',
            justifyContent: 'center',
            marginLeft: 10,
        },
        countBadgeText: {
            color: '#0369a1',
            fontSize: 12,
            fontWeight: '800',
        },
        leaveTypeCard: {
            flexDirection: 'row',
            alignItems: 'center',
            padding: 14,
            marginBottom: 10,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: '#e2e8f0',
            backgroundColor: '#ffffff',
        },
        codeBox: {
            width: 48,
            height: 48,
            borderRadius: 12,
            backgroundColor: '#f1f5f9',
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 12,
        },
        codeText: {
            fontSize: 13,
            fontWeight: '800',
            color: '#334155',
        },
        leaveTypeInfo: {
            flex: 1,
        },
        leaveTypeName: {
            fontSize: 14,
            fontWeight: '800',
            color: '#0f172a',
        },
        leaveTypeMeta: {
            marginTop: 4,
            fontSize: 12,
            color: '#64748b',
        },
        badgeRow: {
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: 7,
            gap: 6,
        },
        statusBadge: {
            alignSelf: 'flex-start',
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: 6,
            backgroundColor: '#dcfce7',
        },
        statusBadgeText: {
            color: '#166534',
            fontSize: 10,
            fontWeight: '800',
        },
        unpaidBadge: {
            backgroundColor: '#fef3c7',
        },
        unpaidBadgeText: {
            color: '#92400e',
        },
        inactiveBadge: {
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: 6,
            backgroundColor: '#fee2e2',
        },
        inactiveBadgeText: {
            color: '#991b1b',
            fontSize: 10,
            fontWeight: '800',
        },
        editArrow: {
            marginLeft: 10,
            color: '#94a3b8',
            fontSize: 28,
            lineHeight: 30,
        },
        centerState: {
            paddingVertical: 40,
            paddingHorizontal: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#ffffff',
            borderRadius: 14,
            borderWidth: 1,
            borderColor: '#e2e8f0',
        },
        stateText: {
            marginTop: 10,
            fontSize: 12,
            color: '#64748b',
            textAlign: 'center',
            lineHeight: 18,
        },
        errorText: {
            fontSize: 13,
            color: '#b91c1c',
            textAlign: 'center',
            lineHeight: 19,
        },
        emptyTitle: {
            fontSize: 15,
            fontWeight: '800',
            color: '#0f172a',
        },
        retryButton: {
            marginTop: 14,
            paddingHorizontal: 18,
            paddingVertical: 10,
            borderRadius: 9,
            backgroundColor: '#e0f2fe',
        },
        retryButtonText: {
            color: '#0369a1',
            fontSize: 12,
            fontWeight: '800',
        },
    });
