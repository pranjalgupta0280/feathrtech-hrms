import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    RefreshControl,
    Modal,
    TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../api/client';
import { colors } from '../constants/theme';

type KanbanColumn = 'To Do' | 'In Progress' | 'In Review' | 'Done' | 'Blocked';

interface Subtask {
    id: string;
    title: string;
    isCompleted: boolean;
    assigneeId?: string;
    dueDate?: string;
}

interface TaskItem {
    id: string;
    taskCode: string;
    title: string;
    description?: string;
    status: KanbanColumn | string;
    priority: 'Low' | 'Medium' | 'High' | 'Critical' | string;
    projectId?: string;
    project?: { id: string; name: string; code: string };
    assigneeId: string;
    assignee?: { id: string; fullName: string; designation?: string; department?: string };
    reporterId: string;
    dueDate?: string;
    estimatedHours?: number;
    loggedHours?: number;
    blockedReason?: string;
    subtasks?: Subtask[];
    totalSubtasks?: number;
    completedSubtasks?: number;
    subtaskProgress?: string;
}

interface ProjectItem {
    id: string;
    name: string;
    code: string;
}

interface AssigneeItem {
    id: string;
    fullName: string;
    email: string;
    role: string;
    department?: string;
}

const COLUMNS: KanbanColumn[] = ['To Do', 'In Progress', 'In Review', 'Done', 'Blocked'];

export default function KanbanBoardScreen({ navigation }: { navigation?: any }) {
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Selected Kanban Column
    const [selectedColumn, setSelectedColumn] = useState<KanbanColumn>('To Do');

    // Filter by Project (null = all projects)
    const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

    // Data from Backend
    const [projects, setProjects] = useState<ProjectItem[]>([]);
    const [assignees, setAssignees] = useState<AssigneeItem[]>([]);
    const [columnsData, setColumnsData] = useState<Record<string, TaskItem[]>>({
        'To Do': [],
        'In Progress': [],
        'In Review': [],
        'Done': [],
        'Blocked': [],
    });
    const [counts, setCounts] = useState<Record<string, number>>({});

    // Phase 3: Create Task Modal State
    const [createModalVisible, setCreateModalVisible] = useState(false);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [taskProjectId, setTaskProjectId] = useState('');
    const [priority, setPriority] = useState('Medium');
    const [assigneeId, setAssigneeId] = useState('');
    const [dueDate, setDueDate] = useState('2026-11-08');
    const [estimatedHours, setEstimatedHours] = useState('8');
    const [creatingTask, setCreatingTask] = useState(false);

    // Inline checklist creation draft
    const [newSubtasks, setNewSubtasks] = useState<Array<{ title: string; assigneeId?: string }>>([]);
    const [subtaskInput, setSubtaskInput] = useState('');

    // Block Reason Modal State
    const [blockModalVisible, setBlockModalVisible] = useState(false);
    const [blockingTaskId, setBlockingTaskId] = useState<string | null>(null);
    const [blockReasonInput, setBlockReasonInput] = useState('');

    // Detailed Task Modal State (Phase 4)
    const [detailModalVisible, setDetailModalVisible] = useState(false);
    const [activeTask, setActiveTask] = useState<TaskItem | null>(null);
    const [inlineSubtaskTitle, setInlineSubtaskTitle] = useState('');
    const [addingSubtask, setAddingSubtask] = useState(false);

    // Load initial user and data
    useEffect(() => {
        AsyncStorage.getItem('user').then((raw) => {
            if (raw) {
                const u = JSON.parse(raw);
                setCurrentUser(u);
                setAssigneeId(u.id); // default self-assignment
            }
        });
        fetchProjects();
        fetchAssignees();
        fetchKanbanBoard();
    }, []);

    const isManagerOrAdmin = useMemo(() => {
        if (!currentUser) return false;
        return ['Reporting Manager', 'Project Manager', 'HR Admin', 'Super Admin', 'Management'].includes(
            currentUser.role
        );
    }, [currentUser]);

    const fetchProjects = async () => {
        try {
            const res = await apiClient.get('/tasks/projects');
            setProjects(Array.isArray(res.data) ? res.data : []);
        } catch {
            // retain empty
        }
    };

    const fetchAssignees = async () => {
        try {
            const res = await apiClient.get('/tasks/assignees');
            setAssignees(Array.isArray(res.data) ? res.data : []);
        } catch {
            // retain empty
        }
    };

    const fetchKanbanBoard = useCallback(async (projId?: string | null) => {
        try {
            setLoading(true);
            const targetProj = projId !== undefined ? projId : selectedProjectId;
            const url = targetProj ? `/tasks/kanban?projectId=${targetProj}` : '/tasks/kanban';

            const res = await apiClient.get(url);
            if (res.data) {
                setColumnsData(res.data.columns || {});
                setCounts(res.data.counts || {});
            }
        } catch (err: any) {
            Alert.alert('Kanban Error', err.response?.data?.message || 'Could not load kanban tasks');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [selectedProjectId]);

    const handleFilterProject = (projId: string | null) => {
        setSelectedProjectId(projId);
        fetchKanbanBoard(projId);
    };

    // State Transition Handler
    const handleTransitionStatus = async (taskId: string, targetStatus: KanbanColumn, blockedReason?: string) => {
        try {
            setLoading(true);
            const res = await apiClient.patch(`/tasks/${taskId}/status`, {
                status: targetStatus,
                blockedReason,
            });

            if (res.data?.warning) {
                Alert.alert('Availability Notice', res.data.warning);
            }

            fetchKanbanBoard();
            if (activeTask && activeTask.id === taskId) {
                setActiveTask(prev => prev ? { ...prev, status: targetStatus, blockedReason } : null);
            }
        } catch (err: any) {
            Alert.alert('Status Change Failed', err.response?.data?.message || 'Transition not allowed');
            setLoading(false);
        }
    };

    // Subtask Toggle Handler
    const handleToggleSubtask = async (subtaskId: string) => {
        try {
            const res = await apiClient.patch(`/tasks/subtasks/${subtaskId}/toggle`);
            if (res.data && activeTask) {
                const updatedSubtasks = activeTask.subtasks?.map(st =>
                    st.id === subtaskId ? { ...st, isCompleted: res.data.isCompleted } : st
                );
                setActiveTask({
                    ...activeTask,
                    subtasks: updatedSubtasks,
                });
            }
            fetchKanbanBoard();
        } catch (err: any) {
            Alert.alert('Subtask Error', err.response?.data?.message || 'Failed to toggle subtask');
        }
    };

    // Inline Add Subtask inside Detail Modal
    const handleAddInlineSubtask = async () => {
        if (!inlineSubtaskTitle.trim() || !activeTask) return;
        try {
            setAddingSubtask(true);
            const res = await apiClient.post(`/tasks/${activeTask.id}/subtasks`, {
                title: inlineSubtaskTitle.trim(),
            });
            if (res.data) {
                setActiveTask(prev => prev ? {
                    ...prev,
                    subtasks: [...(prev.subtasks || []), res.data],
                } : null);
                setInlineSubtaskTitle('');
                fetchKanbanBoard();
            }
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to add subtask');
        } finally {
            setAddingSubtask(false);
        }
    };

    // Phase 3: Submit New Task Creation
    const handleCreateTask = async () => {
        if (!title.trim()) {
            Alert.alert('Missing Field', 'Please provide a title for the task');
            return;
        }

        try {
            setCreatingTask(true);
            const payload: any = {
                title: title.trim(),
                description: description.trim() || undefined,
                priority,
                assigneeId: assigneeId || currentUser?.id,
                dueDate: dueDate || undefined,
                estimatedHours: estimatedHours ? parseFloat(estimatedHours) : undefined,
                subtasks: newSubtasks.map(s => ({
                    title: s.title,
                    assigneeId: s.assigneeId || assigneeId || currentUser?.id,
                })),
            };

            if (taskProjectId) {
                payload.projectId = taskProjectId;
            }

            const res = await apiClient.post('/tasks', payload);

            if (res.data?.warning) {
                Alert.alert('Created with Notice', res.data.warning);
            } else {
                Alert.alert('Task Created', `Task ${res.data?.taskCode || ''} added to ${res.data?.status || 'To Do'}`);
            }

            setCreateModalVisible(false);
            setTitle('');
            setDescription('');
            setNewSubtasks([]);
            fetchKanbanBoard();
        } catch (err: any) {
            Alert.alert('Create Failed', err.response?.data?.message || 'Error creating task');
        } finally {
            setCreatingTask(false);
        }
    };

    const handleAddSubtaskDraft = () => {
        if (!subtaskInput.trim()) return;
        setNewSubtasks((prev) => [...prev, { title: subtaskInput.trim() }]);
        setSubtaskInput('');
    };

    const handleRemoveSubtaskDraft = (index: number) => {
        setNewSubtasks((prev) => prev.filter((_, i) => i !== index));
    };

    // Priority Styling (Monochrome & subtle accents)
    const getPriorityStyle = (p: string) => {
        switch (p) {
            case 'Critical': return { bg: '#fee2e2', text: '#991b1b' };
            case 'High': return { bg: '#fef3c7', text: '#92400e' };
            case 'Medium': return { bg: colors.surfaceSubtle, text: colors.textPrimary };
            default: return { bg: colors.surfaceSubtle, text: colors.textMuted };
        }
    };

    const currentCards = columnsData[selectedColumn] || [];

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* 1. Header Bar */}
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    {navigation && (
                        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
                            <Text style={styles.backBtnText}>‹ Back</Text>
                        </TouchableOpacity>
                    )}
                    <View>
                        <Text style={styles.headerTitle}>Kanban Board</Text>
                        <Text style={styles.headerSub}>Task Engine & Delivery</Text>
                    </View>
                </View>

                {/* + New Task Button */}
                <TouchableOpacity
                    style={styles.newTaskBtn}
                    onPress={() => setCreateModalVisible(true)}
                    activeOpacity={0.8}
                >
                    <Text style={styles.newTaskBtnText}>+ New Task</Text>
                </TouchableOpacity>
            </View>

            {/* 2. Project Filter Chips */}
            <View style={styles.projectFilterBar}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.projectFilterContent}>
                    <TouchableOpacity
                        style={[styles.projChip, selectedProjectId === null && styles.projChipActive]}
                        onPress={() => handleFilterProject(null)}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.projChipText, selectedProjectId === null && styles.projChipTextActive]}>
                            All Projects ({counts.total ?? 0})
                        </Text>
                    </TouchableOpacity>

                    {projects.map((p) => {
                        const isSelected = selectedProjectId === p.id;
                        return (
                            <TouchableOpacity
                                key={p.id}
                                style={[styles.projChip, isSelected && styles.projChipActive]}
                                onPress={() => handleFilterProject(p.id)}
                                activeOpacity={0.7}
                            >
                                <Text style={[styles.projChipText, isSelected && styles.projChipTextActive]}>
                                    {p.code} ({p.name})
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {/* 3. Column Navigation Tabs */}
            <View style={styles.columnsTabBar}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.columnsTabContent}>
                    {COLUMNS.map((col) => {
                        const count = columnsData[col]?.length || 0;
                        const isSelected = selectedColumn === col;

                        return (
                            <TouchableOpacity
                                key={col}
                                style={[styles.colTab, isSelected && styles.colTabActive]}
                                onPress={() => setSelectedColumn(col)}
                                activeOpacity={0.7}
                            >
                                <Text style={[styles.colTabText, isSelected && styles.colTabTextActive]}>
                                    {col}
                                </Text>
                                <View style={[styles.countBadge, isSelected && styles.countBadgeActive]}>
                                    <Text style={[styles.countBadgeText, isSelected && styles.countBadgeTextActive]}>
                                        {count}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {/* 4. Kanban Cards List */}
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchKanbanBoard();
                        }}
                        tintColor="#09090b"
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {loading && !refreshing ? (
                    <ActivityIndicator size="large" color="#09090b" style={{ marginVertical: 30 }} />
                ) : currentCards.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyEmoji}>📋</Text>
                        <Text style={styles.emptyTitle}>No tasks in '{selectedColumn}'</Text>
                        <Text style={styles.emptySub}>Tap '+ New Task' above or move deliverables here.</Text>
                    </View>
                ) : (
                    currentCards.map((task) => {
                        const prio = getPriorityStyle(task.priority);
                        const totalSt = task.totalSubtasks || (task.subtasks?.length || 0);
                        const completedSt = task.completedSubtasks || (task.subtasks?.filter(s => s.isCompleted).length || 0);
                        const progressPercent = totalSt > 0 ? (completedSt / totalSt) * 100 : 0;

                        return (
                            <TouchableOpacity
                                key={task.id}
                                style={[
                                    styles.taskCard,
                                    task.status === 'Blocked' && { borderColor: '#fca5a5' },
                                ]}
                                activeOpacity={0.8}
                                onPress={() => {
                                    setActiveTask(task);
                                    setDetailModalVisible(true);
                                }}
                            >
                                {/* Top Badges: Task Code + Priority + Project */}
                                <View style={styles.cardTopRow}>
                                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                                        <Text style={styles.taskCodeText}>{task.taskCode}</Text>
                                        <View style={[styles.prioBadge, { backgroundColor: prio.bg }]}>
                                            <Text style={[styles.prioText, { color: prio.text }]}>{task.priority}</Text>
                                        </View>
                                    </View>
                                    {task.project && (
                                        <View style={styles.projectTag}>
                                            <Text style={styles.projectTagText}>{task.project.code}</Text>
                                        </View>
                                    )}
                                </View>

                                {/* Title & Snippet */}
                                <Text style={styles.taskTitle}>{task.title}</Text>
                                {task.description ? (
                                    <Text style={styles.taskDesc} numberOfLines={2}>
                                        {task.description}
                                    </Text>
                                ) : null}

                                {/* Blocked Warning Banner */}
                                {task.status === 'Blocked' && task.blockedReason && (
                                    <View style={styles.blockedAlertBox}>
                                        <Text style={styles.blockedAlertText}>
                                            ⚠️ Blocked: {task.blockedReason}
                                        </Text>
                                    </View>
                                )}

                                {/* Subtasks Progress Indicator */}
                                {totalSt > 0 && (
                                    <View style={styles.subtaskProgressContainer}>
                                        <View style={styles.subtaskProgressHeader}>
                                            <Text style={styles.subtaskProgressLabel}>Subtasks</Text>
                                            <Text style={styles.subtaskProgressPercent}>
                                                {completedSt}/{totalSt} ({Math.round(progressPercent)}%)
                                            </Text>
                                        </View>
                                        <View style={styles.progressBarTrack}>
                                            <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
                                        </View>
                                    </View>
                                )}

                                {/* Card Footer: Assignee & Due Date */}
                                <View style={styles.cardFooterRow}>
                                    <View style={styles.assigneeBox}>
                                        <View style={styles.avatarCircle}>
                                            <Text style={styles.avatarText}>
                                                {task.assignee?.fullName
                                                    ? task.assignee.fullName.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()
                                                    : 'U'}
                                            </Text>
                                        </View>
                                        <Text style={styles.assigneeName} numberOfLines={1}>
                                            {task.assignee?.fullName || 'Assigned'}
                                        </Text>
                                    </View>

                                    {task.dueDate && (
                                        <Text style={styles.dueDateText}>📅 {task.dueDate}</Text>
                                    )}
                                </View>

                                {/* Quick Action State Advancement Buttons */}
                                <View style={styles.actionRow}>
                                    {task.status === 'To Do' && (
                                        <TouchableOpacity
                                            style={[styles.quickBtn, styles.quickBtnStart]}
                                            onPress={() => handleTransitionStatus(task.id, 'In Progress')}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={styles.quickBtnText}>Start →</Text>
                                        </TouchableOpacity>
                                    )}

                                    {task.status === 'In Progress' && (
                                        <View style={{ flexDirection: 'row', gap: 6 }}>
                                            <TouchableOpacity
                                                style={[styles.quickBtn, styles.quickBtnBlock]}
                                                onPress={() => {
                                                    setBlockingTaskId(task.id);
                                                    setBlockModalVisible(true);
                                                }}
                                                activeOpacity={0.7}
                                            >
                                                <Text style={[styles.quickBtnText, { color: '#991b1b' }]}>Block</Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={[styles.quickBtn, styles.quickBtnReview]}
                                                onPress={() => handleTransitionStatus(task.id, 'In Review')}
                                                activeOpacity={0.7}
                                            >
                                                <Text style={styles.quickBtnText}>Review →</Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={[styles.quickBtn, styles.quickBtnDone]}
                                                onPress={() => handleTransitionStatus(task.id, 'Done')}
                                                activeOpacity={0.7}
                                            >
                                                <Text style={styles.quickBtnText}>✔ Done</Text>
                                            </TouchableOpacity>
                                        </View>
                                    )}

                                    {task.status === 'In Review' && (
                                        <View style={{ flexDirection: 'row', gap: 6 }}>
                                            <TouchableOpacity
                                                style={[styles.quickBtn, styles.quickBtnReturn]}
                                                onPress={() => handleTransitionStatus(task.id, 'In Progress')}
                                                activeOpacity={0.7}
                                            >
                                                <Text style={[styles.quickBtnText, { color: colors.textPrimary }]}>↩ Return</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.quickBtn, styles.quickBtnDone]}
                                                onPress={() => handleTransitionStatus(task.id, 'Done')}
                                                activeOpacity={0.7}
                                            >
                                                <Text style={styles.quickBtnText}>Approve ✔</Text>
                                            </TouchableOpacity>
                                        </View>
                                    )}

                                    {task.status === 'Blocked' && (
                                        <TouchableOpacity
                                            style={[styles.quickBtn, styles.quickBtnStart]}
                                            onPress={() => handleTransitionStatus(task.id, 'In Progress')}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={styles.quickBtnText}>Unblock 🔓</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </TouchableOpacity>
                        );
                    })
                )}
            </ScrollView>

            {/* CREATE TASK & SUBTASK MODAL */}
            <Modal
                visible={createModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setCreateModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.createModalBox}>
                        <View style={styles.modalHeaderRow}>
                            <Text style={styles.modalHeaderTitle}>Create New Task</Text>
                            <TouchableOpacity onPress={() => setCreateModalVisible(false)}>
                                <Text style={styles.closeIcon}>✕</Text>
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.modalHeaderSub}>Assign project task with checklist items</Text>

                        <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
                            {/* Title */}
                            <Text style={styles.fieldLabel}>TASK TITLE *</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g. Implement OAuth SSO authentication"
                                placeholderTextColor="#a1a1aa"
                                value={title}
                                onChangeText={setTitle}
                            />

                            {/* Description */}
                            <Text style={styles.fieldLabel}>DESCRIPTION (OPTIONAL)</Text>
                            <TextInput
                                style={[styles.input, { height: 55 }]}
                                placeholder="Task scope and deliverables..."
                                placeholderTextColor="#a1a1aa"
                                value={description}
                                onChangeText={setDescription}
                                multiline
                            />

                            {/* Project Picker */}
                            <Text style={styles.fieldLabel}>PROJECT</Text>
                            <View style={styles.chipRow}>
                                <TouchableOpacity
                                    style={[styles.chip, taskProjectId === '' && styles.chipActive]}
                                    onPress={() => setTaskProjectId('')}
                                >
                                    <Text style={[styles.chipText, taskProjectId === '' && styles.chipTextActive]}>Standalone</Text>
                                </TouchableOpacity>
                                {projects.map((p) => (
                                    <TouchableOpacity
                                        key={p.id}
                                        style={[styles.chip, taskProjectId === p.id && styles.chipActive]}
                                        onPress={() => setTaskProjectId(p.id)}
                                    >
                                        <Text style={[styles.chipText, taskProjectId === p.id && styles.chipTextActive]}>{p.code}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Priority */}
                            <Text style={styles.fieldLabel}>PRIORITY</Text>
                            <View style={styles.chipRow}>
                                {['Low', 'Medium', 'High', 'Critical'].map((p) => (
                                    <TouchableOpacity
                                        key={p}
                                        style={[styles.chip, priority === p && styles.chipActive]}
                                        onPress={() => setPriority(p)}
                                    >
                                        <Text style={[styles.chipText, priority === p && styles.chipTextActive]}>{p}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* Assignee Selection */}
                            <Text style={styles.fieldLabel}>
                                ASSIGNEE {isManagerOrAdmin ? '(MANAGERS CAN ASSIGN TEAM)' : '(DEFAULTS TO SELF)'}
                            </Text>
                            {isManagerOrAdmin && assignees.length > 0 ? (
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                                    <View style={{ flexDirection: 'row', gap: 6 }}>
                                        {assignees.map((a) => (
                                            <TouchableOpacity
                                                key={a.id}
                                                style={[styles.chip, assigneeId === a.id && styles.chipActive]}
                                                onPress={() => setAssigneeId(a.id)}
                                            >
                                                <Text style={[styles.chipText, assigneeId === a.id && styles.chipTextActive]}>
                                                    {a.fullName}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </ScrollView>
                            ) : (
                                <View style={styles.readOnlyAssigneeBox}>
                                    <Text style={{ color: colors.textPrimary, fontSize: 13, fontWeight: '600' }}>
                                        👤 {currentUser?.fullName || 'Self'} (Self Assignment)
                                    </Text>
                                </View>
                            )}

                            {/* Due Date & Estimate Hours */}
                            <View style={styles.row}>
                                <View style={styles.flex1}>
                                    <Text style={styles.fieldLabel}>DUE DATE (YYYY-MM-DD)</Text>
                                    <TextInput style={styles.input} value={dueDate} onChangeText={setDueDate} placeholderTextColor="#a1a1aa" />
                                </View>
                                <View style={{ width: 110 }}>
                                    <Text style={styles.fieldLabel}>EST. HOURS</Text>
                                    <TextInput style={styles.input} value={estimatedHours} onChangeText={setEstimatedHours} keyboardType="numeric" placeholderTextColor="#a1a1aa" />
                                </View>
                            </View>

                            {/* Inline Subtasks Adder */}
                            <Text style={[styles.fieldLabel, { marginTop: 12 }]}>CHECKLIST ITEMS ({newSubtasks.length})</Text>
                            <View style={styles.row}>
                                <TextInput
                                    style={[styles.input, styles.flex1]}
                                    placeholder="Add subtask item..."
                                    placeholderTextColor="#a1a1aa"
                                    value={subtaskInput}
                                    onChangeText={setSubtaskInput}
                                />
                                <TouchableOpacity style={styles.addSubtaskBtn} onPress={handleAddSubtaskDraft} activeOpacity={0.8}>
                                    <Text style={styles.addSubtaskBtnText}>+ Add</Text>
                                </TouchableOpacity>
                            </View>

                            {/* Subtask draft list */}
                            {newSubtasks.map((st, idx) => (
                                <View key={idx} style={styles.subtaskDraftItem}>
                                    <Text style={styles.subtaskDraftText}>☑️ {st.title}</Text>
                                    <TouchableOpacity onPress={() => handleRemoveSubtaskDraft(idx)}>
                                        <Text style={{ color: '#b91c1c', fontWeight: 'bold' }}>✕</Text>
                                    </TouchableOpacity>
                                </View>
                            ))}
                        </ScrollView>

                        {/* Modal Action Buttons */}
                        <View style={styles.modalActionRow}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setCreateModalVisible(false)}
                                disabled={creatingTask}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.modalSubmitBtn}
                                onPress={handleCreateTask}
                                disabled={creatingTask}
                            >
                                {creatingTask ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                    <Text style={styles.modalSubmitText}>Create Task</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* TASK DETAIL & SUBTASK CHECKLIST MODAL */}
            <Modal
                visible={detailModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setDetailModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.createModalBox}>
                        {activeTask && (
                            <>
                                <View style={styles.modalHeaderRow}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.taskCodeText}>{activeTask.taskCode}</Text>
                                        <Text style={styles.modalHeaderTitle}>{activeTask.title}</Text>
                                    </View>
                                    <TouchableOpacity onPress={() => setDetailModalVisible(false)}>
                                        <Text style={styles.closeIcon}>✕</Text>
                                    </TouchableOpacity>
                                </View>

                                <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
                                    {activeTask.description ? (
                                        <Text style={styles.detailModalDesc}>{activeTask.description}</Text>
                                    ) : null}

                                    {/* Meta pills */}
                                    <View style={{ flexDirection: 'row', gap: 6, marginVertical: 8, flexWrap: 'wrap' }}>
                                        <View style={[styles.prioBadge, { backgroundColor: getPriorityStyle(activeTask.priority).bg }]}>
                                            <Text style={[styles.prioText, { color: getPriorityStyle(activeTask.priority).text }]}>{activeTask.priority} Priority</Text>
                                        </View>
                                        <View style={[styles.prioBadge, { backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.border }]}>
                                            <Text style={{ color: colors.textPrimary, fontSize: 11, fontWeight: '700' }}>
                                                Status: {activeTask.status}
                                            </Text>
                                        </View>
                                        {activeTask.dueDate && (
                                            <View style={[styles.prioBadge, { backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.border }]}>
                                                <Text style={{ color: colors.textSecondary, fontSize: 11 }}>📅 Due: {activeTask.dueDate}</Text>
                                            </View>
                                        )}
                                    </View>

                                    {/* Subtasks Interactive Checklist */}
                                    <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                                        CHECKLIST ({activeTask.subtasks?.length || 0})
                                    </Text>

                                    {activeTask.subtasks?.map((st) => (
                                        <TouchableOpacity
                                            key={st.id}
                                            style={styles.subtaskCheckRow}
                                            onPress={() => handleToggleSubtask(st.id)}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={styles.checkboxIcon}>
                                                {st.isCompleted ? '☑️' : '⬜'}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.subtaskCheckText,
                                                    st.isCompleted && styles.subtaskCheckTextDone,
                                                ]}
                                            >
                                                {st.title}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}

                                    {/* Add Subtask Directly in Task */}
                                    <View style={[styles.row, { marginTop: 12 }]}>
                                        <TextInput
                                            style={[styles.input, styles.flex1]}
                                            placeholder="Add subtask..."
                                            placeholderTextColor="#a1a1aa"
                                            value={inlineSubtaskTitle}
                                            onChangeText={setInlineSubtaskTitle}
                                        />
                                        <TouchableOpacity
                                            style={styles.addSubtaskBtn}
                                            onPress={handleAddInlineSubtask}
                                            disabled={addingSubtask}
                                        >
                                            <Text style={styles.addSubtaskBtnText}>+ Add</Text>
                                        </TouchableOpacity>
                                    </View>
                                </ScrollView>

                                <View style={{ marginTop: 14 }}>
                                    <TouchableOpacity
                                        style={styles.modalCancelBtn}
                                        onPress={() => setDetailModalVisible(false)}
                                    >
                                        <Text style={[styles.modalCancelText, { textAlign: 'center' }]}>Close</Text>
                                    </TouchableOpacity>
                                </View>
                            </>
                        )}
                    </View>
                </View>
            </Modal>

            {/* BLOCK REASON MODAL */}
            <Modal
                visible={blockModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setBlockModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalBoxSmall}>
                        <Text style={styles.modalHeaderTitle}>Mark Task Blocked</Text>
                        <Text style={styles.modalHeaderSub}>Provide reason for blocking this deliverable</Text>

                        <TextInput
                            style={[styles.input, { height: 65, marginTop: 10 }]}
                            placeholder="e.g. Waiting on third-party webhook API credentials..."
                            placeholderTextColor="#a1a1aa"
                            value={blockReasonInput}
                            onChangeText={setBlockReasonInput}
                            multiline
                        />

                        <View style={styles.modalActionRow}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setBlockModalVisible(false)}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.modalSubmitBtn, { backgroundColor: '#b91c1c' }]}
                                onPress={() => {
                                    if (!blockReasonInput.trim()) {
                                        Alert.alert('Required', 'Please enter a reason for blocking');
                                        return;
                                    }
                                    if (blockingTaskId) {
                                        handleTransitionStatus(blockingTaskId, 'Blocked', blockReasonInput.trim());
                                    }
                                    setBlockModalVisible(false);
                                    setBlockReasonInput('');
                                }}
                            >
                                <Text style={styles.modalSubmitText}>Block Task</Text>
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
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 16,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    backBtn: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    backBtnText: {
        color: colors.textPrimary,
        fontSize: 13,
        fontWeight: '700',
    },
    headerTitle: {
        color: colors.textPrimary,
        fontSize: 18,
        fontWeight: '800',
    },
    headerSub: {
        color: colors.textMuted,
        fontSize: 11,
        marginTop: 1,
    },
    newTaskBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
    },
    newTaskBtnText: {
        color: colors.primaryText,
        fontSize: 12,
        fontWeight: '700',
    },
    projectFilterBar: {
        backgroundColor: colors.surface,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    projectFilterContent: {
        paddingHorizontal: 16,
        gap: 8,
    },
    projChip: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
    },
    projChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    projChipText: {
        color: colors.textSecondary,
        fontSize: 12,
        fontWeight: '600',
    },
    projChipTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    columnsTabBar: {
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    columnsTabContent: {
        paddingHorizontal: 16,
        gap: 12,
    },
    colTab: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 12,
        paddingHorizontal: 4,
    },
    colTabActive: {
        borderBottomWidth: 2,
        borderColor: colors.primary,
    },
    colTabText: {
        color: colors.textMuted,
        fontSize: 13,
        fontWeight: '600',
    },
    colTabTextActive: {
        color: colors.textPrimary,
        fontWeight: '800',
    },
    countBadge: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 8,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    countBadgeActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    countBadgeText: {
        color: colors.textPrimary,
        fontSize: 10,
        fontWeight: '700',
    },
    countBadgeTextActive: {
        color: '#ffffff',
    },
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40,
    },
    emptyCard: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 14,
        marginTop: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    emptyEmoji: {
        fontSize: 28,
        marginBottom: 8,
    },
    emptyTitle: {
        color: colors.textPrimary,
        fontSize: 15,
        fontWeight: '700',
    },
    emptySub: {
        color: colors.textMuted,
        fontSize: 12,
        marginTop: 4,
    },
    taskCard: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    taskCodeText: {
        color: colors.textPrimary,
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    prioBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
    },
    prioText: {
        fontSize: 10,
        fontWeight: '700',
    },
    projectTag: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
    },
    projectTagText: {
        color: colors.textSecondary,
        fontSize: 10,
        fontWeight: '700',
    },
    taskTitle: {
        color: colors.textPrimary,
        fontSize: 15,
        fontWeight: '700',
        marginBottom: 4,
    },
    taskDesc: {
        color: colors.textSecondary,
        fontSize: 12,
        lineHeight: 16,
        marginBottom: 8,
    },
    blockedAlertBox: {
        backgroundColor: '#fef2f2',
        padding: 8,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: '#fca5a5',
        marginBottom: 8,
    },
    blockedAlertText: {
        color: '#991b1b',
        fontSize: 11,
        fontWeight: '600',
    },
    subtaskProgressContainer: {
        backgroundColor: colors.surfaceSubtle,
        padding: 10,
        borderRadius: 8,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: colors.borderSubtle,
    },
    subtaskProgressHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    subtaskProgressLabel: {
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: '600',
    },
    subtaskProgressPercent: {
        color: colors.textPrimary,
        fontSize: 11,
        fontWeight: '700',
    },
    progressBarTrack: {
        height: 4,
        backgroundColor: colors.border,
        borderRadius: 2,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: colors.primary,
    },
    cardFooterRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 10,
        borderTopWidth: 1,
        borderColor: colors.borderSubtle,
        marginBottom: 8,
    },
    assigneeBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    avatarCircle: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        color: colors.textPrimary,
        fontSize: 10,
        fontWeight: '700',
    },
    assigneeName: {
        color: colors.textPrimary,
        fontSize: 12,
        fontWeight: '600',
    },
    dueDateText: {
        color: colors.textMuted,
        fontSize: 11,
        fontWeight: '600',
    },
    actionRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 6,
        marginTop: 4,
    },
    quickBtn: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 6,
    },
    quickBtnStart: {
        backgroundColor: colors.primary,
    },
    quickBtnReview: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    quickBtnDone: {
        backgroundColor: colors.primary,
    },
    quickBtnBlock: {
        backgroundColor: '#fef2f2',
        borderWidth: 1,
        borderColor: '#fca5a5',
    },
    quickBtnReturn: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    quickBtnText: {
        color: '#ffffff',
        fontSize: 11,
        fontWeight: '700',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    createModalBox: {
        width: '100%',
        maxWidth: 440,
        backgroundColor: colors.surface,
        borderRadius: 18,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalBoxSmall: {
        width: '100%',
        maxWidth: 380,
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    modalHeaderTitle: {
        color: colors.textPrimary,
        fontSize: 18,
        fontWeight: '800',
    },
    modalHeaderSub: {
        color: colors.textMuted,
        fontSize: 12,
        marginBottom: 12,
        marginTop: 2,
    },
    closeIcon: {
        color: colors.textMuted,
        fontSize: 18,
        fontWeight: 'bold',
        padding: 4,
    },
    fieldLabel: {
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: '700',
        marginBottom: 6,
        marginTop: 10,
        letterSpacing: 0.5,
    },
    input: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        color: colors.textPrimary,
        fontSize: 13,
    },
    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 4,
    },
    chip: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    chipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    chipText: {
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: '600',
    },
    chipTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    readOnlyAssigneeBox: {
        backgroundColor: colors.surfaceSubtle,
        padding: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 4,
    },
    row: {
        flexDirection: 'row',
        gap: 8,
    },
    flex1: {
        flex: 1,
    },
    addSubtaskBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 14,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    addSubtaskBtnText: {
        color: colors.primaryText,
        fontSize: 12,
        fontWeight: '700',
    },
    subtaskDraftItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: colors.surfaceSubtle,
        padding: 10,
        borderRadius: 8,
        marginTop: 6,
        borderWidth: 1,
        borderColor: colors.border,
    },
    subtaskDraftText: {
        color: colors.textPrimary,
        fontSize: 12,
        flex: 1,
    },
    modalActionRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
        marginTop: 18,
    },
    modalCancelBtn: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    modalCancelText: {
        color: colors.textPrimary,
        fontSize: 13,
        fontWeight: '600',
    },
    modalSubmitBtn: {
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: colors.primary,
        minWidth: 100,
        alignItems: 'center',
    },
    modalSubmitText: {
        color: colors.primaryText,
        fontSize: 13,
        fontWeight: '700',
    },
    detailModalDesc: {
        color: colors.textSecondary,
        fontSize: 13,
        lineHeight: 18,
        marginBottom: 10,
    },
    subtaskCheckRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderColor: colors.borderSubtle,
    },
    checkboxIcon: {
        fontSize: 16,
    },
    subtaskCheckText: {
        color: colors.textPrimary,
        fontSize: 13,
        flex: 1,
    },
    subtaskCheckTextDone: {
        color: colors.textMuted,
        textDecorationLine: 'line-through',
    },
});
