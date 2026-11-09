// frontend/src/screens/PortfolioScreen.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import apiClient from '../api/client';
import CreateProjectModal from '../components/CreateProjectModal';

interface MilestoneItem {
    id: string;
    projectId: string;
    projectName: string;
    fullLabel: string;
    dateLabel: string;
    isMissed: boolean;
    status: string;
}

interface ProjectCardItem {
    id: string;
    name: string;
    code: string;
    department: string;
    pmName: string;
    status: string;
    health: string; // 'Green', 'Amber', 'Red'
    actualProgress: number;
    plannedProgress: number;
    nextMilestoneText: string;
}

export default function PortfolioScreen({ navigation }: { navigation?: any }) {
    const [counts, setCounts] = useState({ green: 6, amber: 2, red: 1, total: 9 });
    const [milestones, setMilestones] = useState<MilestoneItem[]>([
        {
            id: 'm-1',
            projectId: 'p-cp',
            projectName: 'Client Portal',
            fullLabel: 'M2 · Build sprint 1 · Client Portal',
            dateLabel: '23 Oct',
            isMissed: false,
            status: 'At risk',
        },
        {
            id: 'm-2',
            projectId: 'p-erp',
            projectName: 'ERP Integration',
            fullLabel: 'Data migration · ERP Integration',
            dateLabel: 'Missed',
            isMissed: true,
            status: 'Missed',
        },
        {
            id: 'm-3',
            projectId: 'p-hr',
            projectName: 'HR Self-service',
            fullLabel: 'Pilot launch · HR Self-service',
            dateLabel: '04 Nov',
            isMissed: false,
            status: 'Not started',
        },
    ]);

    const [projects, setProjects] = useState<ProjectCardItem[]>([
        {
            id: 'p-erp',
            name: 'ERP Integration',
            code: 'PRJ-012',
            department: 'Delivery',
            pmName: 'Neha Sharma',
            status: 'Active',
            health: 'Red',
            actualProgress: 38,
            plannedProgress: 61,
            nextMilestoneText: 'next: UAT · 30 Oct',
        },
        {
            id: 'p-cp',
            name: 'Client Portal Revamp',
            code: 'PRJ-014',
            department: 'Engineering',
            pmName: 'Neha Sharma',
            status: 'Active',
            health: 'Amber',
            actualProgress: 46,
            plannedProgress: 54,
            nextMilestoneText: 'next: M2 · 23 Oct',
        },
        {
            id: 'p-mob',
            name: 'Mobile App Phase 1',
            code: 'PRJ-015',
            department: 'Engineering',
            pmName: 'Aarav Mehta',
            status: 'Active',
            health: 'Amber',
            actualProgress: 22,
            plannedProgress: 30,
            nextMilestoneText: 'next: Design sign-off · 16 Oct',
        },
        {
            id: 'p-hr',
            name: 'HR Self-service',
            code: 'PRJ-016',
            department: 'Operations',
            pmName: 'Priya Nair',
            status: 'Active',
            health: 'Green',
            actualProgress: 72,
            plannedProgress: 70,
            nextMilestoneText: 'next: Pilot · 04 Nov',
        },
    ]);

    // Active filters
    const [selectedHealthFilter, setSelectedHealthFilter] = useState<string | null>(null);
    const [departmentFilter, setDepartmentFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('active');

    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Modal
    const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);
    const [isDeptModalVisible, setIsDeptModalVisible] = useState(false);

    const fetchPortfolio = useCallback(async () => {
        try {
            setLoading(true);
            const params: any = {
                department: departmentFilter !== 'all' ? departmentFilter : undefined,
                status: statusFilter !== 'all' ? statusFilter : undefined,
                health: selectedHealthFilter || undefined,
            };

            const res = await apiClient.get('/projects/portfolio', { params });
            if (res.data) {
                if (res.data.counts) setCounts(res.data.counts);
                if (Array.isArray(res.data.milestones)) setMilestones(res.data.milestones);
                if (Array.isArray(res.data.projects)) setProjects(res.data.projects);
            }
        } catch {
            // Keep default sample figures matching SCR-PJ-08
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [departmentFilter, statusFilter, selectedHealthFilter]);

    useEffect(() => {
        fetchPortfolio();
    }, [fetchPortfolio]);

    const handleHealthCardPress = (healthName: 'Green' | 'Amber' | 'Red') => {
        if (selectedHealthFilter === healthName) {
            setSelectedHealthFilter(null);
        } else {
            setSelectedHealthFilter(healthName);
        }
    };

    const filteredProjects = selectedHealthFilter
        ? projects.filter((p) => p.health.toLowerCase() === selectedHealthFilter.toLowerCase())
        : projects;

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchPortfolio();
                        }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* 1. TOP HEADER: Back + Title + New Project Button */}
                <View style={styles.headerRow}>
                    <View style={styles.headerLeft}>
                        {navigation?.canGoBack() && (
                            <TouchableOpacity
                                style={styles.backButton}
                                onPress={() => navigation.goBack()}
                                activeOpacity={0.7}
                            >
                                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                    <Path d="M19 12H5M12 19l-7-7 7-7" />
                                </Svg>
                            </TouchableOpacity>
                        )}
                        <Text style={styles.headerTitle}>Portfolio</Text>
                    </View>

                    <TouchableOpacity
                        style={styles.newProjectBtn}
                        onPress={() => setIsCreateModalVisible(true)}
                        activeOpacity={0.8}
                    >
                        <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                            <Path d="M12 5v14M5 12h14" />
                        </Svg>
                        <Text style={styles.newProjectBtnText}>New Project</Text>
                    </TouchableOpacity>
                </View>

                {/* 2. FILTER PILLS ROW: [All departments ▼] [Active ▼] [PM ▼] */}
                <View style={styles.filterPillsRow}>
                    <TouchableOpacity
                        style={[styles.filterPillDark]}
                        onPress={() => setIsDeptModalVisible(true)}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.filterPillDarkText}>
                            {departmentFilter === 'all' ? 'All departments' : departmentFilter}
                        </Text>
                        <Text style={styles.arrowIconWhite}>▼</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.filterPillLight}
                        onPress={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.filterPillLightText}>
                            {statusFilter === 'active' ? 'Active' : 'All status'}
                        </Text>
                        <Text style={styles.arrowIcon}>▼</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.filterPillLight}
                        onPress={() => setSelectedHealthFilter(null)}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.filterPillLightText}>
                            {selectedHealthFilter ? `${selectedHealthFilter}` : 'PM'}
                        </Text>
                        <Text style={styles.arrowIcon}>▼</Text>
                    </TouchableOpacity>
                </View>

                {/* 3. 3 HEALTH SUMMARY CARDS (Top color stripes: Green, Amber, Red) */}
                <View style={styles.healthCardsRow}>
                    {/* Green Card */}
                    <TouchableOpacity
                        style={[
                            styles.healthCard,
                            styles.healthCardGreen,
                            selectedHealthFilter === 'Green' && styles.healthCardActive,
                        ]}
                        onPress={() => handleHealthCardPress('Green')}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.healthLabel}>Green</Text>
                        <Text style={styles.healthNumber}>{counts.green}</Text>
                    </TouchableOpacity>

                    {/* Amber Card */}
                    <TouchableOpacity
                        style={[
                            styles.healthCard,
                            styles.healthCardAmber,
                            selectedHealthFilter === 'Amber' && styles.healthCardActive,
                        ]}
                        onPress={() => handleHealthCardPress('Amber')}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.healthLabel}>Amber</Text>
                        <Text style={styles.healthNumber}>{counts.amber}</Text>
                    </TouchableOpacity>

                    {/* Red Card */}
                    <TouchableOpacity
                        style={[
                            styles.healthCard,
                            styles.healthCardRed,
                            selectedHealthFilter === 'Red' && styles.healthCardActive,
                        ]}
                        onPress={() => handleHealthCardPress('Red')}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.healthLabel}>Red</Text>
                        <Text style={styles.healthNumber}>{counts.red}</Text>
                    </TouchableOpacity>
                </View>

                {/* 4. CARD: Milestones in the next 30 days */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionHeading}>Milestones in the next 30 days</Text>
                        <TouchableOpacity activeOpacity={0.7}>
                            <Text style={styles.sectionLink}>All</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.milestonesList}>
                        {milestones.map((ms, idx) => (
                            <View key={ms.id || idx} style={styles.milestoneRow}>
                                <Text style={styles.milestoneLabel} numberOfLines={1}>
                                    {ms.fullLabel}
                                </Text>
                                <Text
                                    style={[
                                        styles.milestoneDate,
                                        ms.isMissed && styles.milestoneDateMissed,
                                    ]}
                                >
                                    {ms.dateLabel}
                                </Text>
                            </View>
                        ))}
                    </View>
                </View>

                {/* 5. CARD: Projects (with dual actual/planned progress bars) */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionHeading}>Projects</Text>
                        <Text style={styles.actualPlannedSubtitle}>actual / planned</Text>
                    </View>

                    <View style={styles.projectsList}>
                        {filteredProjects.map((proj, pIdx) => {
                            const isRed = proj.health.toLowerCase() === 'red';
                            const isAmber = proj.health.toLowerCase() === 'amber';
                            const barColor = isRed ? '#dc2626' : isAmber ? '#d97706' : '#16a34a';

                            return (
                                <TouchableOpacity
                                    key={proj.id || pIdx}
                                    style={[styles.projectRow, pIdx > 0 && styles.projectRowBorder]}
                                    onPress={() => {
                                        if (navigation) {
                                            navigation.navigate('ProjectDetail', {
                                                projectId: proj.id,
                                                projectName: proj.name,
                                                projectCode: proj.code,
                                                pmName: proj.pmName,
                                            });
                                        }
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.projectHeaderRow}>
                                        {/* Status Dot */}
                                        <View style={[styles.healthDot, { backgroundColor: barColor }]} />

                                        <View style={styles.projectTextCol}>
                                            <Text style={styles.projectNameText}>{proj.name}</Text>
                                            <Text style={styles.projectSubText}>
                                                {proj.pmName} · {proj.nextMilestoneText}
                                            </Text>
                                        </View>
                                    </View>

                                    {/* Progress Bar & actual/planned figures */}
                                    <View style={styles.progressRow}>
                                        <View style={styles.progressTrack}>
                                            {/* Planned progress underlay */}
                                            <View
                                                style={[
                                                    styles.progressPlannedFill,
                                                    { width: `${Math.min(100, Math.max(5, proj.plannedProgress))}%` },
                                                ]}
                                            />
                                            {/* Actual progress bar */}
                                            <View
                                                style={[
                                                    styles.progressActualFill,
                                                    {
                                                        width: `${Math.min(100, Math.max(5, proj.actualProgress))}%`,
                                                        backgroundColor: barColor,
                                                    },
                                                ]}
                                            />
                                        </View>
                                        <Text style={styles.progressValText}>
                                            {proj.actualProgress}% / {proj.plannedProgress}%
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                <View style={{ height: 40 }} />
            </ScrollView>

            {/* CREATE PROJECT MODAL (Table 11) */}
            <CreateProjectModal
                visible={isCreateModalVisible}
                onClose={() => setIsCreateModalVisible(false)}
                onProjectCreated={() => fetchPortfolio()}
            />

            {/* DEPARTMENT FILTER MODAL */}
            <Modal
                visible={isDeptModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsDeptModalVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalBackdrop}
                    activeOpacity={1}
                    onPress={() => setIsDeptModalVisible(false)}
                >
                    <View style={styles.deptModalCard}>
                        <Text style={styles.modalHeading}>Filter by Department</Text>
                        {['all', 'Engineering', 'Delivery', 'Operations', 'Finance'].map((d) => (
                            <TouchableOpacity
                                key={d}
                                style={[
                                    styles.deptOptionRow,
                                    departmentFilter === d && styles.deptOptionActive,
                                ]}
                                onPress={() => {
                                    setDepartmentFilter(d);
                                    setIsDeptModalVisible(false);
                                }}
                            >
                                <Text
                                    style={[
                                        styles.deptOptionText,
                                        departmentFilter === d && styles.deptOptionTextActive,
                                    ]}
                                >
                                    {d === 'all' ? 'All departments' : d}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 24,
    },

    // 1. Header
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    backButton: {
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 22,
        fontWeight: '800',
        color: '#09090b',
        letterSpacing: -0.5,
    },
    newProjectBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#09090b',
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 20,
    },
    newProjectBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#ffffff',
    },

    // 2. Filter Pills
    filterPillsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 14,
    },
    filterPillDark: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#0f172a',
        paddingVertical: 7,
        paddingHorizontal: 14,
        borderRadius: 20,
    },
    filterPillDarkText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#ffffff',
    },
    arrowIconWhite: {
        fontSize: 9,
        color: '#ffffff',
    },
    filterPillLight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 20,
    },
    filterPillLightText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
    },
    arrowIcon: {
        fontSize: 9,
        color: '#64748b',
    },

    // 3. Health Summary Cards
    healthCardsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 14,
    },
    healthCard: {
        flex: 1,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderTopWidth: 4,
    },
    healthCardGreen: {
        borderTopColor: '#16a34a',
    },
    healthCardAmber: {
        borderTopColor: '#d97706',
    },
    healthCardRed: {
        borderTopColor: '#dc2626',
    },
    healthCardActive: {
        backgroundColor: '#f8fafc',
        borderColor: '#09090b',
    },
    healthLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
        marginBottom: 4,
    },
    healthNumber: {
        fontSize: 20,
        fontWeight: '800',
        color: '#09090b',
    },

    // 4. Section Card (Milestones & Projects)
    sectionCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 14,
        marginBottom: 14,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    sectionHeading: {
        fontSize: 14,
        fontWeight: '700',
        color: '#09090b',
    },
    sectionLink: {
        fontSize: 12,
        fontWeight: '600',
        color: '#2563eb',
    },
    actualPlannedSubtitle: {
        fontSize: 11,
        fontWeight: '500',
        color: '#64748b',
    },

    // Milestones list
    milestonesList: {
        gap: 10,
    },
    milestoneRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    milestoneLabel: {
        flex: 1,
        fontSize: 12,
        fontWeight: '600',
        color: '#1e293b',
        marginRight: 8,
    },
    milestoneDate: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748b',
    },
    milestoneDateMissed: {
        color: '#dc2626',
        fontWeight: '700',
    },

    // Projects list
    projectsList: {
        gap: 12,
    },
    projectRow: {
        paddingVertical: 4,
    },
    projectRowBorder: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#f1f5f9',
        paddingTop: 12,
    },
    projectHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },
    healthDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        marginRight: 10,
    },
    projectTextCol: {
        flex: 1,
    },
    projectNameText: {
        fontSize: 13.5,
        fontWeight: '700',
        color: '#0f172a',
    },
    projectSubText: {
        fontSize: 11,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 1,
    },
    progressRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 20,
    },
    progressTrack: {
        flex: 1,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#f1f5f9',
        overflow: 'hidden',
        marginRight: 10,
        position: 'relative',
    },
    progressPlannedFill: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        backgroundColor: '#e2e8f0',
        borderRadius: 3,
    },
    progressActualFill: {
        height: '100%',
        borderRadius: 3,
    },
    progressValText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#0f172a',
        width: 65,
        textAlign: 'right',
    },

    // Modal
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    deptModalCard: {
        width: '100%',
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
    },
    modalHeading: {
        fontSize: 15,
        fontWeight: '800',
        color: '#09090b',
        marginBottom: 12,
    },
    deptOptionRow: {
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    deptOptionActive: {
        backgroundColor: '#f1f5f9',
    },
    deptOptionText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#334155',
    },
    deptOptionTextActive: {
        color: '#0284c7',
        fontWeight: '700',
    },
});

