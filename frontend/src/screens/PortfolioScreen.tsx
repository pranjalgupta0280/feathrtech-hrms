// frontend/src/screens/PortfolioScreen.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
    Modal,
    TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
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
    priority?: string;
    type?: string;
    clientName?: string | null;
    startDate?: string;
    targetEndDate?: string;
    budgetHours?: number;
    totalTasks?: number;
    completedTasks?: number;
    inProgressTasks?: number;
    totalLoggedHours?: number;
}

export default function PortfolioScreen({ navigation }: { navigation?: any }) {
    const [counts, setCounts] = useState({ green: 6, amber: 2, red: 1, total: 9 });
    const [milestones, setMilestones] = useState<MilestoneItem[]>([]);
    const [projects, setProjects] = useState<ProjectCardItem[]>([]);

    // Active filters
    const [selectedHealthFilter, setSelectedHealthFilter] = useState<string | null>(null);
    const [departmentFilter, setDepartmentFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('active');
    const [searchQuery, setSearchQuery] = useState('');

    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Modal
    const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);
    const [isDeptModalVisible, setIsDeptModalVisible] = useState(false);
    const [user, setUser] = useState<any>(null);

    useEffect(() => {
        AsyncStorage.getItem('user').then((raw) => {
            if (raw) {
                try {
                    setUser(JSON.parse(raw));
                } catch {
                    // ignore
                }
            }
        });
    }, []);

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
            // Keep existing state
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

    const filteredProjects = useMemo(() => {
        let list = projects;
        if (selectedHealthFilter) {
            list = list.filter((p) => p.health.toLowerCase() === selectedHealthFilter.toLowerCase());
        }
        if (searchQuery.trim().length > 0) {
            const q = searchQuery.trim().toLowerCase();
            list = list.filter((p) =>
                p.name.toLowerCase().includes(q) ||
                p.code.toLowerCase().includes(q) ||
                p.pmName.toLowerCase().includes(q) ||
                p.department.toLowerCase().includes(q) ||
                (p.clientName && p.clientName.toLowerCase().includes(q))
            );
        }
        return list;
    }, [projects, selectedHealthFilter, searchQuery]);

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
                        <View>
                            <Text style={styles.headerTitle}>Portfolio & Projects</Text>
                            <Text style={styles.headerSubtitle}>Ongoing Initiatives, Progress & Health</Text>
                        </View>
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

                {/* 2. REAL-TIME SEARCH BAR */}
                <View style={styles.searchBarContainer}>
                    <Text style={styles.searchIcon}>🔍</Text>
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search ongoing projects by name, code, PM..."
                        placeholderTextColor="#94a3b8"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        clearButtonMode="while-editing"
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity
                            onPress={() => setSearchQuery('')}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            <Text style={styles.clearSearchBtn}>✕</Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* 3. FILTER PILLS ROW: [All departments ▼] [Active / All status] [PM / Health Reset] */}
                <ScrollView>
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
                            style={[styles.filterPillLight, statusFilter === 'active' && styles.filterPillSelected]}
                            onPress={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
                            activeOpacity={0.8}
                        >
                            <Text style={[styles.filterPillLightText, statusFilter === 'active' && styles.filterPillSelectedText]}>
                                {statusFilter === 'active' ? '● Ongoing (Active)' : 'All Statuses'}
                            </Text>
                        </TouchableOpacity>

                        {selectedHealthFilter && (
                            <TouchableOpacity
                                style={[styles.filterPillLight, styles.filterPillReset]}
                                onPress={() => setSelectedHealthFilter(null)}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.filterPillResetText}>✕ Clear {selectedHealthFilter}</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </ScrollView>

                {/* 4. HEALTH KPI SUMMARY CARDS */}
                <View style={styles.healthCardsRow}>
                    <TouchableOpacity
                        style={[
                            styles.healthCard,
                            styles.healthCardGreen,
                            selectedHealthFilter === 'Green' && styles.healthCardActive,
                        ]}
                        onPress={() => handleHealthCardPress('Green')}
                        activeOpacity={0.7}
                    >
                        <View style={styles.healthLabelRow}>
                            <View style={[styles.healthDotSmall, { backgroundColor: '#16a34a' }]} />
                            <Text style={styles.healthLabel}>Green</Text>
                        </View>
                        <Text style={styles.healthNumber}>{counts.green}</Text>
                        <Text style={styles.healthSubLabel}>On Track</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[
                            styles.healthCard,
                            styles.healthCardAmber,
                            selectedHealthFilter === 'Amber' && styles.healthCardActive,
                        ]}
                        onPress={() => handleHealthCardPress('Amber')}
                        activeOpacity={0.7}
                    >
                        <View style={styles.healthLabelRow}>
                            <View style={[styles.healthDotSmall, { backgroundColor: '#d97706' }]} />
                            <Text style={styles.healthLabel}>Amber</Text>
                        </View>
                        <Text style={styles.healthNumber}>{counts.amber}</Text>
                        <Text style={styles.healthSubLabel}>At Risk</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[
                            styles.healthCard,
                            styles.healthCardRed,
                            selectedHealthFilter === 'Red' && styles.healthCardActive,
                        ]}
                        onPress={() => handleHealthCardPress('Red')}
                        activeOpacity={0.7}
                    >
                        <View style={styles.healthLabelRow}>
                            <View style={[styles.healthDotSmall, { backgroundColor: '#dc2626' }]} />
                            <Text style={styles.healthLabel}>Red</Text>
                        </View>
                        <Text style={styles.healthNumber}>{counts.red}</Text>
                        <Text style={styles.healthSubLabel}>Critical</Text>
                    </TouchableOpacity>
                </View>

                {/* 5. ONGOING PROJECTS LIST (HERO SECTION) */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <View>
                            <Text style={styles.sectionHeading}>
                                Ongoing Projects ({filteredProjects.length})
                            </Text>
                            <Text style={styles.sectionSubHeading}>
                                Tap any project to open detailed status & progress report
                            </Text>
                        </View>
                        <View style={styles.liveBadge}>
                            <View style={styles.liveDot} />
                            <Text style={styles.liveBadgeText}>LIVE</Text>
                        </View>
                    </View>

                    <View style={styles.projectsList}>
                        {filteredProjects.length === 0 ? (
                            <View style={styles.emptyCard}>
                                <Text style={styles.emptyEmoji}>📋</Text>
                                <Text style={styles.emptyTitle}>No Ongoing Projects Found</Text>
                                <Text style={styles.emptySub}>
                                    No projects matched the selected filters. Pull down to refresh or clear filters.
                                </Text>
                            </View>
                        ) : (
                            filteredProjects.map((proj, pIdx) => {
                                const isRed = (proj.health || '').toLowerCase() === 'red';
                                const isAmber = (proj.health || '').toLowerCase() === 'amber';
                                const barColor = isRed ? '#dc2626' : isAmber ? '#d97706' : '#16a34a';
                                const healthBadgeBg = isRed ? '#fee2e2' : isAmber ? '#fef3c7' : '#dcfce7';
                                const healthBadgeText = isRed ? '#991b1b' : isAmber ? '#92400e' : '#166534';

                                return (
                                    <TouchableOpacity
                                        key={proj.id || pIdx}
                                        style={styles.projectCardItem}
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
                                        {/* Row 1: Code + Type + Health badge + Status badge */}
                                        <View style={styles.cardTopRow}>
                                            <View style={styles.codeAndTypeBox}>
                                                <View style={styles.codePill}>
                                                    <Text style={styles.codePillText}>{proj.code}</Text>
                                                </View>
                                                {proj.clientName ? (
                                                    <View style={styles.typePill}>
                                                        <Text style={styles.typePillText} numberOfLines={1}>
                                                            {proj.clientName}
                                                        </Text>
                                                    </View>
                                                ) : (
                                                    <View style={styles.typePill}>
                                                        <Text style={styles.typePillText}>{proj.type || 'Internal'}</Text>
                                                    </View>
                                                )}
                                            </View>

                                            <View style={styles.statusAndHealthBox}>
                                                <View style={[styles.healthBadge, { backgroundColor: healthBadgeBg }]}>
                                                    <View style={[styles.healthDotMicro, { backgroundColor: barColor }]} />
                                                    <Text style={[styles.healthBadgeText, { color: healthBadgeText }]}>
                                                        {proj.health.toUpperCase()}
                                                    </Text>
                                                </View>
                                                <View style={styles.statusPill}>
                                                    <Text style={styles.statusPillText}>{proj.status}</Text>
                                                </View>
                                            </View>
                                        </View>

                                        {/* Row 2: Project Title */}
                                        <Text style={styles.projectCardTitle}>{proj.name}</Text>

                                        {/* Row 3: Department & PM metadata */}
                                        <View style={styles.metaRow}>
                                            <Text style={styles.metaText}>
                                                🏢 {proj.department}   ·   👤 PM: {proj.pmName}
                                            </Text>
                                            {proj.targetEndDate && (
                                                <Text style={styles.metaDueDate}>Due: {proj.targetEndDate}</Text>
                                            )}
                                        </View>

                                        {/* Row 4: Progress Report Box */}
                                        <View style={styles.progressReportBox}>
                                            <View style={styles.progressHeaderRow}>
                                                <Text style={styles.progressReportLabel}>PROGRESS REPORT</Text>
                                                <Text style={styles.progressStatText}>
                                                    <Text style={{ fontWeight: '800', color: barColor }}>
                                                        {proj.actualProgress}%
                                                    </Text>
                                                    <Text style={{ color: '#64748b' }}> actual  /  {proj.plannedProgress}% plan</Text>
                                                </Text>
                                            </View>

                                            {/* Progress Bar Track */}
                                            <View style={styles.progressBarTrack}>
                                                <View
                                                    style={[
                                                        styles.progressPlannedBar,
                                                        { width: `${Math.min(100, Math.max(5, proj.plannedProgress))}%` },
                                                    ]}
                                                />
                                                <View
                                                    style={[
                                                        styles.progressActualBar,
                                                        {
                                                            width: `${Math.min(100, Math.max(5, proj.actualProgress))}%`,
                                                            backgroundColor: barColor,
                                                        },
                                                    ]}
                                                />
                                            </View>

                                            {/* Pills below progress bar */}
                                            <View style={styles.statsPillRow}>
                                                {proj.totalTasks !== undefined && proj.totalTasks > 0 && (
                                                    <View style={styles.statChip}>
                                                        <Text style={styles.statChipText}>
                                                            ✓ {proj.completedTasks || 0}/{proj.totalTasks} tasks
                                                        </Text>
                                                    </View>
                                                )}
                                                {proj.totalLoggedHours !== undefined && proj.totalLoggedHours > 0 && (
                                                    <View style={styles.statChip}>
                                                        <Text style={styles.statChipText}>
                                                            ⏱ {proj.totalLoggedHours}h logged
                                                        </Text>
                                                    </View>
                                                )}
                                                <View style={[styles.statChip, { backgroundColor: '#f1f5f9' }]}>
                                                    <Text style={styles.statChipText} numberOfLines={1}>
                                                        🎯 {proj.nextMilestoneText}
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>

                                        {/* Row 5: Action Link Footer */}
                                        <View style={styles.cardActionFooter}>
                                            <Text style={styles.cardActionFooterText}>
                                                View details, status & progress report
                                            </Text>
                                            <Text style={styles.cardActionChevron}>›</Text>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })
                        )}
                    </View>
                </View>

                {/* 6. UPCOMING MILESTONES (NEXT 30 DAYS) */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <View>
                            <Text style={styles.sectionHeading}>Upcoming Milestones (30 Days)</Text>
                            <Text style={styles.sectionSubHeading}>Target milestone deadlines across all projects</Text>
                        </View>
                    </View>

                    <View style={styles.milestonesList}>
                        {milestones.length === 0 ? (
                            <Text style={styles.emptyMilestoneText}>No pending milestones in the next 30 days.</Text>
                        ) : (
                            milestones.map((ms, idx) => (
                                <View key={ms.id || idx} style={[styles.milestoneRow, idx > 0 && styles.milestoneRowBorder]}>
                                    <View style={styles.milestoneTextCol}>
                                        <Text style={styles.milestoneLabel} numberOfLines={1}>
                                            {ms.fullLabel}
                                        </Text>
                                        <Text style={styles.milestoneProjectSub}>{ms.projectName}</Text>
                                    </View>
                                    <View style={[styles.milestoneBadge, ms.isMissed && styles.milestoneBadgeMissed]}>
                                        <Text
                                            style={[
                                                styles.milestoneDate,
                                                ms.isMissed && styles.milestoneDateMissed,
                                            ]}
                                        >
                                            {ms.dateLabel}
                                        </Text>
                                    </View>
                                </View>
                            ))
                        )}
                    </View>
                </View>

                <View style={{ height: 40 }} />
            </ScrollView>

            {/* CREATE PROJECT MODAL (Table 11) */}
            <CreateProjectModal
                visible={isCreateModalVisible}
                onClose={() => setIsCreateModalVisible(false)}
                onProjectCreated={() => fetchPortfolio()}
                currentUser={user}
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
        marginBottom: 10,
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
        fontSize: 20,
        fontWeight: '800',
        color: '#09090b',
        letterSpacing: -0.5,
    },
    headerSubtitle: {
        fontSize: 11,
        color: '#64748b',
        fontWeight: '500',
        marginTop: 1,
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

    // Search Bar
    searchBarContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        borderWidth: 1.5,
        borderColor: '#e2e8f0',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginBottom: 12,
    },
    searchIcon: {
        fontSize: 14,
        marginRight: 8,
    },
    searchInput: {
        flex: 1,
        fontSize: 13,
        color: '#09090b',
        padding: 0,
    },
    clearSearchBtn: {
        fontSize: 14,
        color: '#94a3b8',
        paddingHorizontal: 4,
        fontWeight: '700',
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
    filterPillSelected: {
        borderColor: '#2563eb',
        backgroundColor: '#eff6ff',
    },
    filterPillSelectedText: {
        color: '#1d4ed8',
        fontWeight: '700',
    },
    filterPillReset: {
        borderColor: '#fca5a5',
        backgroundColor: '#fef2f2',
    },
    filterPillResetText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#dc2626',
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
        paddingVertical: 10,
        paddingHorizontal: 10,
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
        borderWidth: 1.5,
    },
    healthLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginBottom: 2,
    },
    healthDotSmall: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    healthLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: '#64748b',
    },
    healthNumber: {
        fontSize: 20,
        fontWeight: '800',
        color: '#09090b',
    },
    healthSubLabel: {
        fontSize: 10,
        color: '#94a3b8',
        fontWeight: '500',
        marginTop: 1,
    },

    // 4. Section Card (Ongoing Projects & Milestones)
    sectionCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        padding: 14,
        marginBottom: 14,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
    },
    sectionHeading: {
        fontSize: 15,
        fontWeight: '800',
        color: '#09090b',
    },
    sectionSubHeading: {
        fontSize: 11,
        color: '#64748b',
        fontWeight: '500',
        marginTop: 2,
    },
    liveBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#ecfdf5',
        borderWidth: 1,
        borderColor: '#a7f3d0',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 10,
    },
    liveDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#10b981',
    },
    liveBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#047857',
        letterSpacing: 0.5,
    },

    // Projects list & cards
    projectsList: {
        gap: 12,
    },
    emptyCard: {
        alignItems: 'center',
        paddingVertical: 30,
        paddingHorizontal: 16,
    },
    emptyEmoji: {
        fontSize: 32,
        marginBottom: 8,
    },
    emptyTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#0f172a',
        marginBottom: 4,
    },
    emptySub: {
        fontSize: 12,
        color: '#64748b',
        textAlign: 'center',
    },

    projectCardItem: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 14,
        padding: 14,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 3,
        elevation: 1,
    },
    cardTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    codeAndTypeBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flex: 1,
        marginRight: 6,
    },
    codePill: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    codePillText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#1e293b',
        letterSpacing: 0.5,
    },
    typePill: {
        backgroundColor: '#fafafa',
        borderWidth: 1,
        borderColor: '#e4e4e7',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
        maxWidth: 140,
    },
    typePillText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#52525b',
    },
    statusAndHealthBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    healthBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    healthDotMicro: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    healthBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    statusPill: {
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
    },
    statusPillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#1d4ed8',
    },
    projectCardTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#0f172a',
        marginBottom: 4,
    },
    metaRow: {
        flexDirection: 'column',
        alignItems: 'flex-start',
        marginBottom: 10,
        gap: 4,
    },
    metaText: {
        fontSize: 12,
        fontWeight: '500',
        color: '#64748b',
        width: '100%',
        flexShrink: 1,
    },
    metaDueDate: {
        fontSize: 11,
        fontWeight: '600',
        color: '#475569',
        flexShrink: 1,
    },

    // Progress Report inside card
    progressReportBox: {
        backgroundColor: '#f8fafc',
        borderRadius: 10,
        padding: 10,
        marginBottom: 10,
    },
    progressHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
    },
    progressReportLabel: {
        fontSize: 10,
        fontWeight: '800',
        color: '#475569',
        letterSpacing: 0.5,
    },
    progressStatText: {
        fontSize: 11,
    },
    progressBarTrack: {
        height: 7,
        borderRadius: 4,
        backgroundColor: '#e2e8f0',
        overflow: 'hidden',
        position: 'relative',
        marginBottom: 8,
    },
    progressPlannedBar: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        backgroundColor: '#cbd5e1',
        borderRadius: 4,
    },
    progressActualBar: {
        height: '100%',
        borderRadius: 4,
    },
    statsPillRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    statChip: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
    },
    statChipText: {
        fontSize: 10,
        fontWeight: '600',
        color: '#334155',
    },

    cardActionFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9',
    },
    cardActionFooterText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#2563eb',
    },
    cardActionChevron: {
        fontSize: 16,
        fontWeight: '800',
        color: '#2563eb',
    },

    // Milestones list
    milestonesList: {
        gap: 10,
    },
    emptyMilestoneText: {
        fontSize: 12,
        color: '#94a3b8',
        paddingVertical: 8,
        textAlign: 'center',
    },
    milestoneRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    milestoneRowBorder: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#f1f5f9',
        paddingTop: 10,
    },
    milestoneTextCol: {
        flex: 1,
        marginRight: 8,
    },
    milestoneLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1e293b',
    },
    milestoneProjectSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    milestoneBadge: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    milestoneBadgeMissed: {
        backgroundColor: '#fef2f2',
    },
    milestoneDate: {
        fontSize: 11,
        fontWeight: '700',
        color: '#475569',
    },
    milestoneDateMissed: {
        color: '#dc2626',
        fontWeight: '800',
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

