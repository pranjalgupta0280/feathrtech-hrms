import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
    StyleSheet,
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    TextInput,
    KeyboardAvoidingView,
    Platform,
    Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { colors } from '../../constants/theme';
import DatePickerField from '../../components/DatePickerField';
import { hasPermission, isSuperAdmin } from '../../utils/permissions';

type KanbanColumn = 'To Do' | 'In Progress' | 'In Review' | 'Done' | 'Blocked';

interface Subtask {
    id: string;
    title: string;
    isCompleted: boolean;
    assigneeId?: string;
    dueDate?: string;
}

interface UserBrief {
    id: string;
    fullName: string;
    email?: string;
    role?: string;
    department?: string;
    designation?: string;
    isFree?: boolean;
    leaveInfo?: {
        type: string;
        startDate: string;
        endDate: string;
        status: string;
    } | null;
}

interface ProjectItem {
    id: string;
    name: string;
    code: string;
}

const COLUMNS: KanbanColumn[] = ['To Do', 'In Progress', 'In Review', 'Done', 'Blocked'];

const getFormattedDate = (daysAhead: number = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

export default function TaskDetailScreen({ route, navigation }: { route: any; navigation: any }) {
    const scrollViewRef = useRef<any>(null);
    const isSubtaskFocusedRef = useRef(false);
    const [keyboardHeight, setKeyboardHeight] = useState(0);

    const scrollSubtaskToView = useCallback(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
        setTimeout(() => {
            scrollViewRef.current?.scrollToEnd({ animated: true });
        }, 100);
        setTimeout(() => {
            scrollViewRef.current?.scrollToEnd({ animated: true });
        }, 250);
    }, []);

    useEffect(() => {
        const showSub = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
            (e) => {
                const h = e?.endCoordinates ? e.endCoordinates.height : 320;
                setKeyboardHeight(h);
                if (isSubtaskFocusedRef.current) {
                    setTimeout(() => {
                        scrollViewRef.current?.scrollToEnd({ animated: true });
                    }, 60);
                    setTimeout(() => {
                        scrollViewRef.current?.scrollToEnd({ animated: true });
                    }, 240);
                }
            }
        );
        const hideSub = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
            () => {
                setKeyboardHeight(0);
            }
        );
        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, []);
    const initialTask = route.params?.task || {};
    const [task, setTask] = useState<any>(initialTask);
    const [currentUser, setCurrentUser] = useState<any>(route.params?.user || null);
    const [loadingDetail, setLoadingDetail] = useState(false);
    const [saving, setSaving] = useState(false);

    // Projects list for PM assignment
    const [projects, setProjects] = useState<ProjectItem[]>([]);

    // PM Editable Form States
    const [title, setTitle] = useState(initialTask.title || '');
    const [description, setDescription] = useState(initialTask.description || '');
    const [status, setStatus] = useState<KanbanColumn | string>(initialTask.status || 'To Do');
    const [priority, setPriority] = useState<string>(initialTask.priority || 'Medium');
    const [projectId, setProjectId] = useState<string>(initialTask.projectId || '');
    const [dueDate, setDueDate] = useState<string>(initialTask.dueDate || '');
    const [estimatedHours, setEstimatedHours] = useState<string>(
        initialTask.estimatedHours ? String(initialTask.estimatedHours) : '8'
    );

    // Assignees & Watchers (up to 10 each)
    const [assignees, setAssignees] = useState<UserBrief[]>(
        initialTask.assignees && initialTask.assignees.length > 0
            ? initialTask.assignees
            : (initialTask.assignee ? [initialTask.assignee] : [])
    );
    const [watchers, setWatchers] = useState<UserBrief[]>(initialTask.watchers || []);

    // Dropdown toggles & searches
    const [assigneeList, setAssigneeList] = useState<UserBrief[]>([]);
    const [watcherList, setWatcherList] = useState<UserBrief[]>([]);
    const [assigneeDropdownOpen, setAssigneeDropdownOpen] = useState(false);
    const [watcherDropdownOpen, setWatcherDropdownOpen] = useState(false);
    const [assigneeSearch, setAssigneeSearch] = useState('');
    const [watcherSearch, setWatcherSearch] = useState('');
    const [loadingAvailability, setLoadingAvailability] = useState(false);

    // Subtasks
    const [subtasks, setSubtasks] = useState<Subtask[]>(initialTask.subtasks || []);
    const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
    const [addingSubtask, setAddingSubtask] = useState(false);

    //dropdown 
    const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
    const [projectSearchQuery, setProjectSearchQuery] = useState('');
    const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
    const [taskProjectId, setTaskProjectId] = useState('');
    const [selectedAssignees, setSelectedAssignees] = useState<UserBrief[]>([]);
    // const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
    // Check if logged-in user has PM / Admin privileges or is Project / Task Creator
    const isManagerOrAdmin = useMemo(() => {
        if (!currentUser) return false;

        // 1. Managerial / Admin roles
        const hasManagerRole = ['Reporting Manager', 'Project Manager', 'HR Admin', 'Super Admin', 'Management'].includes(
            currentUser.role
        );
        if (hasManagerRole) return true;

        // 2. Creator or PM of the project
        if (task.project && (task.project.createdById === currentUser.id || task.project.pmId === currentUser.id)) {
            return true;
        }

        // 3. Creator / Reporter of this task
        const reporterId = task.reporterId || task.reporter?.id;
        if (reporterId && reporterId === currentUser.id) {
            return true;
        }

        // 4. Granular permissions (direct or role-based)
        if (Array.isArray(currentUser.permissions)) {
            if (
                currentUser.permissions.includes('task.edit_all') ||
                currentUser.permissions.includes('task.edit_assigned') ||
                currentUser.permissions.includes('project.create')
            ) {
                return true;
            }
        }

        return false;
    }, [currentUser, task]);

    // Check if user is a Watcher in view-only mode
    const isWatcherOnly = useMemo(() => {
        if (!currentUser) return false;
        const inWatchers = watchers.some((w) => w.id === currentUser.id);
        const inAssignees = assignees.some((a) => a.id === currentUser.id) || task.assigneeId === currentUser.id;
        return inWatchers && !isManagerOrAdmin && !inAssignees;
    }, [currentUser, watchers, assignees, task, isManagerOrAdmin]);

    // Check if user is the Task Creator (or Project Creator, or Super Admin)
    // Check if user is the Task Creator (or Project Creator, or has task.delete / Super Admin)
    const isTaskCreator = useMemo(() => {
        if (!currentUser || !task) return false;
        const reporterId = task.reporterId || task.reporter?.id;
        const isSuperAdmin = currentUser.role === 'Super Admin';
        const isProjectCreator = task.project && (task.project.createdById === currentUser.id || task.project.pmId === currentUser.id);
        return (reporterId && reporterId === currentUser.id) || isProjectCreator || isSuperAdmin || hasPermission(currentUser, 'task.delete');
    }, [currentUser, task]);

    const [deletingTask, setDeletingTask] = useState(false);

    const handleDeleteTask = () => {
        Alert.alert(
            'Delete Task',
            `Are you sure you want to permanently delete task "${task.taskCode || task.title}"? This cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setDeletingTask(true);
                            await apiClient.delete(`/tasks/${task.id}`);
                            Alert.alert('Task Deleted', 'The task was successfully deleted.', [
                                { text: 'OK', onPress: () => navigation.goBack() },
                            ]);
                        } catch (err: any) {
                            const msg = err.response?.data?.message || err.message || 'Failed to delete task.';
                            Alert.alert('Error', Array.isArray(msg) ? msg.join(', ') : msg);
                        } finally {
                            setDeletingTask(false);
                        }
                    },
                },
            ]
        );
    };

    // Check if current user can check/uncheck this specific subtask
    const canUserToggleSubtask = (st: Subtask): boolean => {
        if (!currentUser) return false;
        // 1. PM, Project Creator, or Super Admin can check/uncheck ANY subtask
        if (isManagerOrAdmin) return true;

        // 2. Watchers can only watch not change
        const inWatchers = watchers.some((w) => w.id === currentUser.id);
        if (inWatchers && st.assigneeId !== currentUser.id) return false;

        // 3. Respective assignee can check/uncheck their own subtask
        if (st.assigneeId && st.assigneeId === currentUser.id) return true;

        // 4. If subtask has no specific assignee, primary task assignee can toggle it
        if (!st.assigneeId && (task.assigneeId === currentUser.id || assignees.some((a) => a.id === currentUser.id))) return true;

        return false;
    };

    // Load fresh deep details and user
    useEffect(() => {
        if (!currentUser) {
            AsyncStorage.getItem('user').then((raw) => {
                if (raw) setCurrentUser(JSON.parse(raw));
            });
        }
        fetchProjects();
        fetchWatchers();
        if (task.id) {
            fetchFreshTaskDetail(task.id);
        }
    }, [task.id]);

    const fetchFreshTaskDetail = async (taskId: string) => {
        try {
            setLoadingDetail(true);
            const res = await apiClient.get(`/tasks/${taskId}`);
            if (res.data) {
                const t = res.data;
                setTask(t);
                setTitle(t.title || '');
                setDescription(t.description || '');
                setStatus(t.status || 'To Do');
                setPriority(t.priority || 'Medium');
                setProjectId(t.projectId || '');
                setDueDate(t.dueDate || '');
                setEstimatedHours(t.estimatedHours ? String(t.estimatedHours) : '8');

                const freshAssignees = t.assignees && t.assignees.length > 0
                    ? t.assignees
                    : (t.assignee ? [t.assignee] : []);
                setAssignees(freshAssignees);
                setWatchers(t.watchers || []);
                setSubtasks(t.subtasks || []);

                if (t.dueDate) {
                    fetchAssigneeAvailability(t.dueDate);
                }
            }
        } catch {
            // retain initial
        } finally {
            setLoadingDetail(false);
        }
    };

    const fetchProjects = async () => {
        try {
            const res = await apiClient.get('/tasks/projects');
            setProjects(Array.isArray(res.data) ? res.data : []);
        } catch {
            // retain empty
        }
    };

    const fetchWatchers = async () => {
        try {
            const res = await apiClient.get('/tasks/watchers');
            setWatcherList(Array.isArray(res.data) ? res.data : []);
        } catch {
            // retain empty
        }
    };

    const fetchAssigneeAvailability = async (targetDate: string, targetProjectId?: string) => {
        if (!targetDate) return;
        try {
            setLoadingAvailability(true);
            const pId = targetProjectId !== undefined ? targetProjectId : taskProjectId;
            const params: Record<string, string> = { date: targetDate };
            if (pId) params.projectId = pId;
            const res = await apiClient.get('/tasks/assignees', { params });
            const data: UserBrief[] = Array.isArray(res.data) ? res.data : [];
            setAssigneeList(data);

            // Re-validate already selected assignees on the new date / project
            setSelectedAssignees((prev) => {
                const updated: UserBrief[] = [];
                prev.forEach((p) => {
                    const fresh = data.find((d) => d.id === p.id);
                    if (fresh && fresh.isFree) {
                        updated.push(fresh);
                    }
                });
                return updated;
            });
        } catch {
            // retain existing
        } finally {
            setLoadingAvailability(false);
        }
    };

    // Toggle Assignee (Up to 10)
    const handleToggleAssignee = (user: UserBrief) => {
        const isSelected = assignees.some((a) => a.id === user.id);
        if (isSelected) {
            setAssignees((prev) => prev.filter((a) => a.id !== user.id));
            return;
        }

        if (user.isFree === false) {
            const leaveDesc = user.leaveInfo
                ? `${user.leaveInfo.type} from ${user.leaveInfo.startDate} to ${user.leaveInfo.endDate}`
                : 'an active leave';
            Alert.alert(
                'Assignee Unavailable',
                `${user.fullName} is on leave on ${dueDate || 'the due date'} (${leaveDesc}). Assignees must be available on the target due date.`
            );
            return;
        }

        if (assignees.length >= 10) {
            Alert.alert('Limit Reached', 'You can assign up to 10 assignees maximum.');
            return;
        }

        setAssignees((prev) => [...prev, user]);
    };

    // Toggle Watcher (Up to 10)
    const handleToggleWatcher = (user: UserBrief) => {
        const isSelected = watchers.some((w) => w.id === user.id);
        if (isSelected) {
            setWatchers((prev) => prev.filter((w) => w.id !== user.id));
            return;
        }

        if (watchers.length >= 10) {
            Alert.alert('Limit Reached', 'You can assign up to 10 watchers maximum.');
            return;
        }

        setWatchers((prev) => [...prev, user]);
    };

    // PM Save Task Changes
    const handleSaveTaskDetails = async () => {
        if (!title.trim()) {
            Alert.alert('Missing Title', 'Please enter a task title.');
            return;
        }

        if (!dueDate.trim()) {
            Alert.alert('Missing Due Date', 'Due date is required to evaluate team availability.');
            return;
        }

        const todayStr = getFormattedDate(0);
        if (dueDate.trim() < todayStr && task?.status !== 'Done') {
            Alert.alert(
                'Invalid Due Date',
                `Due date cannot be set to a past date (${dueDate.trim()}). Please choose today (${todayStr}) or a future date.`
            );
            return;
        }

        if (assignees.length === 0) {
            Alert.alert('No Assignees', 'A task must have at least one assignee.');
            return;
        }

        if (assignees.length > 10) {
            Alert.alert('Limit Exceeded', 'A task can have up to 10 assignees maximum.');
            return;
        }

        if (watchers.length > 10) {
            Alert.alert('Limit Exceeded', 'A task can have up to 10 watchers maximum.');
            return;
        }

        try {
            setSaving(true);
            const payload: any = {
                title: title.trim(),
                description: description.trim() || undefined,
                status,
                priority,
                projectId: projectId || undefined,
                dueDate: dueDate.trim(),
                estimatedHours: estimatedHours ? parseFloat(estimatedHours) : undefined,
                assigneeIds: assignees.map((a) => a.id),
                watcherIds: watchers.map((w) => w.id),
            };

            const res = await apiClient.patch(`/tasks/${task.id}`, payload);
            if (res.data?.task) {
                setTask(res.data.task);
                Alert.alert('Changes Saved', 'Task details have been updated successfully.');
            }
        } catch (err: any) {
            Alert.alert('Update Failed', err.response?.data?.message || 'Failed to update task.');
        } finally {
            setSaving(false);
        }
    };

    // Subtask Toggle (PM: any subtask; Respective Assignee: own subtask only; Watchers: view-only)
    const handleToggleSubtask = async (st: Subtask) => {
        if (!canUserToggleSubtask(st)) {
            const inWatchers = watchers.some((w) => w.id === currentUser?.id);
            if (inWatchers) {
                Alert.alert('Read-Only Access', 'Watchers have view-only access and cannot check or uncheck subtasks.');
            } else {
                Alert.alert('Permission Denied', 'Only the Project Manager or the respective assigned member can check or uncheck this subtask.');
            }
            return;
        }

        try {
            const res = await apiClient.patch(`/tasks/subtasks/${st.id}/toggle`);
            if (res.data?.subtask) {
                setSubtasks((prev) =>
                    prev.map((s) => (s.id === st.id ? { ...s, isCompleted: res.data.subtask.isCompleted } : s))
                );
            }
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to toggle subtask');
        }
    };

    // PM Add Subtask
    const handleAddSubtask = async () => {
        if (!newSubtaskTitle.trim() || !task.id) return;
        try {
            setAddingSubtask(true);
            const res = await apiClient.post(`/tasks/${task.id}/subtasks`, {
                title: newSubtaskTitle.trim(),
            });
            if (res.data?.subtask) {
                setSubtasks((prev) => [...prev, res.data.subtask]);
                setNewSubtaskTitle('');
                setTimeout(() => {
                    scrollViewRef.current?.scrollToEnd({ animated: true });
                }, 100);
            }
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to add subtask');
        } finally {
            setAddingSubtask(false);
        }
    };

    // PM Delete Subtask
    const handleDeleteSubtask = async (subtaskId: string) => {
        try {
            await apiClient.delete(`/tasks/subtasks/${subtaskId}`);
            setSubtasks((prev) => prev.filter((s) => s.id !== subtaskId));
        } catch (err: any) {
            Alert.alert('Error', err.response?.data?.message || 'Could not delete subtask');
        }
    };

    // Priority Styling
    const getPriorityStyle = (p: string) => {
        switch (p) {
            case 'Critical': return { bg: '#fee2e2', text: '#991b1b' };
            case 'High': return { bg: '#fef3c7', text: '#92400e' };
            case 'Medium': return { bg: colors.surfaceSubtle, text: colors.textPrimary };
            default: return { bg: colors.surfaceSubtle, text: colors.textMuted };
        }
    };

    const filteredAssignees = useMemo(() => {
        if (!assigneeSearch.trim()) return assigneeList;
        const q = assigneeSearch.toLowerCase();
        return assigneeList.filter(
            (u) =>
                u.fullName.toLowerCase().includes(q) ||
                (u.department && u.department.toLowerCase().includes(q)) ||
                (u.designation && u.designation.toLowerCase().includes(q))
        );
    }, [assigneeList, assigneeSearch]);

    const filteredWatchers = useMemo(() => {
        const pool = watcherList.length > 0 ? watcherList : assigneeList;
        if (!watcherSearch.trim()) return pool;
        const q = watcherSearch.toLowerCase();
        return pool.filter(
            (u) =>
                u.fullName.toLowerCase().includes(q) ||
                (u.department && u.department.toLowerCase().includes(q)) ||
                (u.designation && u.designation.toLowerCase().includes(q))
        );
    }, [watcherList, assigneeList, watcherSearch]);

    const completedSubtasksCount = useMemo(() => {
        return subtasks.filter((s) => s.isCompleted).length;
    }, [subtasks]);

    const subtaskPercent = useMemo(() => {
        if (subtasks.length > 0) {
            return Math.round((completedSubtasksCount / subtasks.length) * 100);
        }
        const isDone = ['done', 'completed'].includes((status || '').trim().toLowerCase());
        return isDone ? 100 : 0;
    }, [subtasks.length, completedSubtasksCount, status]);

    const selectedProject = useMemo(() => {
        return projects.find((p) => p.id === taskProjectId);
    }, [projects, taskProjectId]);
    const filteredProjects = useMemo(() => {
        if (!projectSearchQuery.trim()) return projects;
        const q = projectSearchQuery.toLowerCase();
        return projects.filter(
            (p) =>
                p.code.toLowerCase().includes(q) ||
                p.name.toLowerCase().includes(q)
        );
    }, [projects, projectSearchQuery]);

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* Top Navigation Bar */}
            <View style={styles.navBar}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                    activeOpacity={0.7}
                >
                    <Text style={styles.backChevron}>‹</Text>
                    <Text style={styles.navTitle}>Task Details</Text>
                </TouchableOpacity>

                {/* Role Mode Pill */}
                <View style={[
                    styles.modeBadge,
                    isWatcherOnly ? styles.modeBadgeWatcher : (isManagerOrAdmin ? styles.modeBadgePm : styles.modeBadgeReadOnly)
                ]}>
                    <Text style={[
                        styles.modeBadgeText,
                        isWatcherOnly ? styles.modeBadgeTextWatcher : (isManagerOrAdmin ? styles.modeBadgeTextPm : styles.modeBadgeTextReadOnly)
                    ]}>
                        {isWatcherOnly ? '👁️ Watcher (View Only)' : (isManagerOrAdmin ? '✏️ Edit Mode' : '👤 Assignee View')}
                    </Text>
                </View>
            </View>

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
            >
                <ScrollView
                    ref={scrollViewRef}
                    style={styles.container}
                    contentContainerStyle={[
                        styles.scrollContent,
                        { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 120 : 160 }
                    ]}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {loadingDetail && (
                        <View style={styles.loadingBanner}>
                            <ActivityIndicator size="small" color="#09090b" />
                            <Text style={styles.loadingBannerText}>Refreshing latest task data...</Text>
                        </View>
                    )}

                    {/* Top Task Header Card */}
                    <View style={styles.card}>
                        <View style={styles.cardHeaderRow}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <Text style={styles.taskCodeBadge}>{task.taskCode || 'TK-TASK'}</Text>
                                {task.project && (
                                    <View style={styles.projectTag}>
                                        <Text style={styles.projectTagText}>{task.project.code}</Text>
                                    </View>
                                )}
                            </View>

                            <View style={[styles.prioBadge, { backgroundColor: getPriorityStyle(isManagerOrAdmin ? priority : task.priority).bg }]}>
                                <Text style={[styles.prioText, { color: getPriorityStyle(isManagerOrAdmin ? priority : task.priority).text }]}>
                                    {isManagerOrAdmin ? priority : task.priority} Priority
                                </Text>
                            </View>
                        </View>

                        {/* ============================================================== */}
                        {/* PM EDITABLE SECTION                                           */}
                        {/* ============================================================== */}
                        {isManagerOrAdmin ? (
                            <>
                                {/* Title Edit */}
                                <Text style={styles.fieldLabel}>TASK TITLE *</Text>
                                <TextInput
                                    style={styles.input}
                                    value={title}
                                    onChangeText={setTitle}
                                    placeholder="Task title..."
                                    placeholderTextColor="#a1a1aa"
                                />

                                {/* Description Edit */}
                                <Text style={styles.fieldLabel}>DESCRIPTION</Text>
                                <TextInput
                                    style={[styles.input, { height: 75 }]}
                                    value={description}
                                    onChangeText={setDescription}
                                    placeholder="Task deliverables and scope..."
                                    placeholderTextColor="#a1a1aa"
                                    multiline
                                />

                                {/* 3. Project Dropdown (Standalone or Project Code) */}
                                <Text style={styles.fieldLabel}>PROJECT</Text>
                                <View style={styles.dropdownContainer}>
                                    <TouchableOpacity
                                        style={[
                                            styles.dropdownToggleBtn,
                                            projectDropdownOpen && styles.dropdownTriggerActive,
                                        ]}
                                        onPress={() => {
                                            if (!projectDropdownOpen) {
                                                fetchProjects();
                                            }
                                            setProjectDropdownOpen(!projectDropdownOpen);
                                        }}
                                        activeOpacity={0.8}
                                    >
                                        <View style={{ flex: 1, marginRight: 8 }}>
                                            <Text style={styles.dropdownToggleText}>
                                                {selectedProject
                                                    ? `[${selectedProject.code}] ${selectedProject.name}`
                                                    : ' Standalone (No Project)'}
                                            </Text>
                                            <Text style={styles.dropdownSubtext}>
                                                {selectedProject
                                                    ? 'Project-scoped task • Assignees filtered to project team'
                                                    : 'Independent task • Available across organization'}
                                            </Text>
                                        </View>
                                        {/* <Text style={styles.dropdownArrow}>
                                                                           {projectDropdownOpen ? '▲ Close' : '▼ Select'}
                                                                       </Text> */}
                                    </TouchableOpacity>

                                    {projectDropdownOpen && (
                                        <View style={styles.dropdownListContainer}>
                                            {projects.length > 4 && (
                                                <TextInput
                                                    style={styles.dropdownSearchInput}
                                                    placeholder="Search project code or name..."
                                                    placeholderTextColor="#a1a1aa"
                                                    value={projectSearchQuery}
                                                    onChangeText={setProjectSearchQuery}
                                                />
                                            )}
                                            <ScrollView
                                                style={{ maxHeight: 200 }}
                                                nestedScrollEnabled={true}
                                                keyboardShouldPersistTaps="handled"
                                            >
                                                {/* Option 1: Standalone */}
                                                <TouchableOpacity
                                                    style={[
                                                        styles.dropdownItemRow,
                                                        taskProjectId === '' && styles.dropdownItemSelected,
                                                    ]}
                                                    onPress={() => {
                                                        setTaskProjectId('');
                                                        setSelectedAssignees([]);
                                                        fetchAssigneeAvailability(dueDate, '');
                                                        setProjectDropdownOpen(false);
                                                    }}
                                                    activeOpacity={0.7}
                                                >
                                                    <View style={styles.dropdownItemLeft}>
                                                        <View style={styles.standaloneBadge}>
                                                            <Text style={styles.standaloneBadgeText}>STANDALONE</Text>
                                                        </View>
                                                        <View style={{ flex: 1 }}>
                                                            <Text style={styles.memberName}>Standalone</Text>
                                                            <Text style={styles.memberSub}>No project association</Text>
                                                        </View>
                                                    </View>
                                                    {/* <Text style={styles.checkIconText}>
                                                                           {taskProjectId === '' ? '☑️' : '⬜'}
                                                                       </Text> */}
                                                </TouchableOpacity>

                                                {/* Option 2..N: Project Codes */}
                                                {filteredProjects.map((p) => {
                                                    const isSelected = taskProjectId === p.id;
                                                    return (
                                                        <TouchableOpacity
                                                            key={p.id}
                                                            style={[
                                                                styles.dropdownItemRow,
                                                                isSelected && styles.dropdownItemSelected,
                                                            ]}
                                                            onPress={() => {
                                                                setTaskProjectId(p.id);
                                                                setSelectedAssignees([]);
                                                                fetchAssigneeAvailability(dueDate, p.id);
                                                                setProjectDropdownOpen(false);
                                                            }}
                                                            activeOpacity={0.7}
                                                        >
                                                            <View style={styles.dropdownItemLeft}>
                                                                <View style={styles.projectCodeBadge}>
                                                                    <Text style={styles.projectCodeBadgeText}>{p.code}</Text>
                                                                </View>
                                                                <View style={{ flex: 1 }}>
                                                                    <Text style={styles.memberName} numberOfLines={1}>{p.name}</Text>
                                                                    <Text style={styles.memberSub}>Code: {p.code}</Text>
                                                                </View>
                                                            </View>
                                                            {/* <Text style={styles.checkIconText}>
                                                                                   {isSelected ? '☑️' : '⬜'}
                                                                               </Text> */}
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </ScrollView>
                                        </View>
                                    )}
                                </View>

                                {/* Status Selector */}
                                <Text style={styles.fieldLabel}>STATUS</Text>
                                <View style={styles.chipRow}>
                                    {COLUMNS.map((col) => (
                                        <TouchableOpacity
                                            key={col}
                                            style={[styles.chip, status === col && styles.chipActive]}
                                            onPress={() => setStatus(col)}
                                        >
                                            <Text style={[styles.chipText, status === col && styles.chipTextActive]}>
                                                {col}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>

                                {/* Priority Selector */}
                                <Text style={styles.fieldLabel}>PRIORITY</Text>
                                <View style={styles.chipRow}>
                                    {['Low', 'Medium', 'High', 'Critical'].map((p) => (
                                        <TouchableOpacity
                                            key={p}
                                            style={[styles.chip, priority === p && styles.chipActive]}
                                            onPress={() => setPriority(p)}
                                        >
                                            <Text style={[styles.chipText, priority === p && styles.chipTextActive]}>
                                                {p}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>

                                {/* Due Date & Availability */}
                                <View style={styles.subCardBox}>
                                    <View style={styles.stepTitleRow}>
                                        <Text style={styles.stepBadge}>DEADLINE</Text>
                                        <Text style={styles.stepTitle}>TARGET DUE DATE *</Text>
                                    </View>
                                    <Text style={styles.stepExplainer}>
                                        Team availability is verified against this date to ensure all assignees are free.
                                    </Text>

                                    <View style={styles.quickDateRow}>
                                        {[
                                            { label: 'Today', days: 0 },
                                            { label: 'Tomorrow', days: 1 },
                                            { label: '+3 Days', days: 3 },
                                            { label: '+1 Week', days: 7 },
                                        ].map((btn) => {
                                            const calculated = getFormattedDate(btn.days);
                                            const isSelected = dueDate === calculated;
                                            return (
                                                <TouchableOpacity
                                                    key={btn.label}
                                                    style={[styles.quickDateBtn, isSelected && styles.quickDateBtnActive]}
                                                    onPress={() => {
                                                        setDueDate(calculated);
                                                        fetchAssigneeAvailability(calculated);
                                                    }}
                                                >
                                                    <Text style={[styles.quickDateText, isSelected && styles.quickDateTextActive]}>
                                                        {btn.label}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>

                                    <DatePickerField
                                        value={dueDate}
                                        onChange={(txt) => {
                                            setDueDate(txt);
                                            if (txt) fetchAssigneeAvailability(txt);
                                        }}
                                        placeholder="YYYY-MM-DD"
                                        required={true}
                                    />

                                    {loadingAvailability && (
                                        <View style={styles.loadingRow}>
                                            <ActivityIndicator size="small" color="#09090b" />
                                            <Text style={styles.loadingText}>Verifying availability for {dueDate}...</Text>
                                        </View>
                                    )}
                                </View>

                                {/* Multiple Assignees (Editable, up to 10) */}
                                <View style={[styles.subCardBox, { marginTop: 12 }]}>
                                    <View style={styles.stepTitleRow}>
                                        <Text style={styles.stepBadge}>ASSIGNEES</Text>
                                        <Text style={styles.stepTitle}>
                                            ASSIGNEES ({assignees.length}/10 SELECTED) *
                                        </Text>
                                    </View>

                                    <TouchableOpacity
                                        style={styles.dropdownToggleBtn}
                                        onPress={() => setAssigneeDropdownOpen(!assigneeDropdownOpen)}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={styles.dropdownToggleText}>
                                            👤 {assignees.length > 0
                                                ? `${assignees.length} Assignee(s) Selected (Max 10)`
                                                : 'Select Assignees (Must be free on due date)'}
                                        </Text>
                                        <Text style={styles.dropdownArrow}>
                                            {assigneeDropdownOpen ? '▲ Close' : '▼ Modify'}
                                        </Text>
                                    </TouchableOpacity>

                                    {assigneeDropdownOpen && (
                                        <View style={styles.dropdownListContainer}>
                                            <TextInput
                                                style={styles.dropdownSearchInput}
                                                placeholder="Search team member..."
                                                placeholderTextColor="#a1a1aa"
                                                value={assigneeSearch}
                                                onChangeText={setAssigneeSearch}
                                            />
                                            <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
                                                {filteredAssignees.map((u) => {
                                                    const isSelected = assignees.some((a) => a.id === u.id);
                                                    const isFree = u.isFree !== false;
                                                    return (
                                                        <TouchableOpacity
                                                            key={u.id}
                                                            style={[
                                                                styles.dropdownItemRow,
                                                                !isFree && styles.dropdownItemDisabled,
                                                                isSelected && styles.dropdownItemSelected,
                                                            ]}
                                                            onPress={() => handleToggleAssignee(u)}
                                                        >
                                                            <View style={styles.dropdownItemLeft}>
                                                                <View
                                                                    style={[
                                                                        styles.statusDot,
                                                                        isFree ? styles.statusDotGreen : styles.statusDotRed,
                                                                    ]}
                                                                />
                                                                <View>
                                                                    <Text style={styles.memberName}>{u.fullName}</Text>
                                                                    <Text style={styles.memberSub}>
                                                                        {u.designation || u.department || 'Member'}
                                                                        {isFree ? ' • 🟢 Free' : ` • 🔴 On Leave`}
                                                                    </Text>
                                                                </View>
                                                            </View>
                                                            <Text style={styles.checkIconText}>
                                                                {isSelected ? '☑️' : (isFree ? '⬜' : '🚫')}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </ScrollView>
                                        </View>
                                    )}

                                    <View style={styles.selectedTagsContainer}>
                                        {assignees.map((a) => (
                                            <View key={a.id} style={styles.selectedTag}>
                                                <Text style={styles.selectedTagText}>👤 {a.fullName}</Text>
                                                <TouchableOpacity onPress={() => handleToggleAssignee(a)}>
                                                    <Text style={styles.selectedTagRemove}>✕</Text>
                                                </TouchableOpacity>
                                            </View>
                                        ))}
                                    </View>
                                </View>

                                {/* Watchers (Editable, up to 10) */}
                                <View style={[styles.subCardBox, { marginTop: 12 }]}>
                                    <View style={styles.stepTitleRow}>
                                        <Text style={[styles.stepBadge, { backgroundColor: '#3f3f46' }]}>WATCHERS</Text>
                                        <Text style={styles.stepTitle}>
                                            WATCHERS ({watchers.length}/10 SELECTED)
                                        </Text>
                                    </View>

                                    <TouchableOpacity
                                        style={styles.dropdownToggleBtn}
                                        onPress={() => setWatcherDropdownOpen(!watcherDropdownOpen)}
                                        activeOpacity={0.8}
                                    >
                                        <Text style={styles.dropdownToggleText}>
                                            👁️ {watchers.length > 0
                                                ? `${watchers.length} Watcher(s) Selected (Max 10)`
                                                : 'Add Watchers (Optional, Max 10)'}
                                        </Text>
                                        <Text style={styles.dropdownArrow}>
                                            {watcherDropdownOpen ? '▲ Close' : '▼ Modify'}
                                        </Text>
                                    </TouchableOpacity>

                                    {watcherDropdownOpen && (
                                        <View style={styles.dropdownListContainer}>
                                            <TextInput
                                                style={styles.dropdownSearchInput}
                                                placeholder="Search watchers..."
                                                placeholderTextColor="#a1a1aa"
                                                value={watcherSearch}
                                                onChangeText={setWatcherSearch}
                                            />
                                            <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
                                                {filteredWatchers.map((u) => {
                                                    const isSelected = watchers.some((w) => w.id === u.id);
                                                    return (
                                                        <TouchableOpacity
                                                            key={u.id}
                                                            style={[
                                                                styles.dropdownItemRow,
                                                                isSelected && styles.dropdownItemSelected,
                                                            ]}
                                                            onPress={() => handleToggleWatcher(u)}
                                                        >
                                                            <View style={styles.dropdownItemLeft}>
                                                                <Text style={{ fontSize: 13 }}>👁️</Text>
                                                                <View>
                                                                    <Text style={styles.memberName}>{u.fullName}</Text>
                                                                    <Text style={styles.memberSub}>{u.department || 'Watcher'}</Text>
                                                                </View>
                                                            </View>
                                                            <Text style={styles.checkIconText}>
                                                                {isSelected ? '☑️' : '⬜'}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </ScrollView>
                                        </View>
                                    )}

                                    <View style={styles.selectedTagsContainer}>
                                        {watchers.map((w) => (
                                            <View key={w.id} style={styles.selectedTag}>
                                                <Text style={styles.selectedTagText}>👁️ {w.fullName}</Text>
                                                <TouchableOpacity onPress={() => handleToggleWatcher(w)}>
                                                    <Text style={styles.selectedTagRemove}>✕</Text>
                                                </TouchableOpacity>
                                            </View>
                                        ))}
                                    </View>
                                </View>

                                {/* Estimated Hours */}
                                <Text style={styles.fieldLabel}>ESTIMATED HOURS</Text>
                                <TextInput
                                    style={styles.input}
                                    value={estimatedHours}
                                    onChangeText={setEstimatedHours}
                                    keyboardType="numeric"
                                    placeholder="8"
                                    placeholderTextColor="#a1a1aa"
                                />
                            </>
                        ) : (
                            /* ============================================================== */
                            /* ASSIGNEE & WATCHER READ-ONLY SECTION                           */
                            /* ============================================================== */
                            <>
                                {/* Read-Only Notice Banner */}
                                <View style={styles.readOnlyBanner}>
                                    <Text style={styles.readOnlyBannerText}>
                                        🔒 Read-Only: Only Project Managers and Admins can modify task metadata, deadline, and assignees.
                                    </Text>
                                </View>

                                {/* Title (Non-editable) */}
                                <Text style={styles.taskTitleStatic}>{task.title}</Text>

                                {/* Description (Non-editable) */}
                                {task.description ? (
                                    <Text style={styles.taskDescStatic}>{task.description}</Text>
                                ) : null}

                                {/* Metric Tiles */}
                                <View style={styles.tilesRow}>
                                    <View style={styles.tile}>
                                        <Text style={styles.tileLabel}>Status</Text>
                                        <Text style={styles.tileValue}>{task.status || 'To Do'}</Text>
                                    </View>
                                    <View style={styles.tile}>
                                        <Text style={styles.tileLabel}>Due Date</Text>
                                        {(() => {
                                            const isOverdue = Boolean(task.dueDate && task.dueDate < getFormattedDate(0) && task.status !== 'Done');
                                            return (
                                                <Text style={[styles.tileValue, isOverdue && { color: '#dc2626', fontWeight: '800' }]}>
                                                    {task.dueDate ? (isOverdue ? `⚠️ ${task.dueDate} (Overdue)` : `📅 ${task.dueDate}`) : 'None'}
                                                </Text>
                                            );
                                        })()}
                                    </View>
                                    <View style={styles.tile}>
                                        <Text style={styles.tileLabel}>Estimated</Text>
                                        <Text style={styles.tileValue}>{task.estimatedHours || 0} hrs</Text>
                                    </View>
                                </View>

                                {/* Assignees (Read-Only List) */}
                                <Text style={[styles.fieldLabel, { marginTop: 12 }]}>
                                    ASSIGNED TEAM ({assignees.length})
                                </Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                    {assignees.map((a) => (
                                        <View key={a.id} style={styles.detailUserPill}>
                                            <View style={styles.miniAvatar}>
                                                <Text style={styles.miniAvatarText}>
                                                    {a.fullName.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()}
                                                </Text>
                                            </View>
                                            <View>
                                                <Text style={styles.detailUserName}>{a.fullName}</Text>
                                                <Text style={styles.detailUserSub}>{a.designation || a.department || 'Assignee'}</Text>
                                            </View>
                                        </View>
                                    ))}
                                </View>

                                {/* Watchers (Read-Only List) */}
                                {watchers.length > 0 && (
                                    <>
                                        <Text style={[styles.fieldLabel, { marginTop: 8 }]}>
                                            WATCHERS ({watchers.length})
                                        </Text>
                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                            {watchers.map((w) => (
                                                <View key={w.id} style={styles.detailUserPill}>
                                                    <Text style={{ fontSize: 13 }}>👁️</Text>
                                                    <View>
                                                        <Text style={styles.detailUserName}>{w.fullName}</Text>
                                                        <Text style={styles.detailUserSub}>{w.department || 'Watcher'}</Text>
                                                    </View>
                                                </View>
                                            ))}
                                        </View>
                                    </>
                                )}
                            </>
                        )}
                    </View>

                    {/* Checklist / Subtasks Card */}
                    <View style={styles.card}>
                        <View style={styles.cardHeaderRow}>
                            <Text style={styles.sectionTitle}>
                                Checklist Deliverables ({completedSubtasksCount}/{subtasks.length})
                            </Text>
                            <Text style={styles.percentText}>{subtaskPercent}% Done</Text>
                        </View>

                        {/* Progress Bar */}
                        <View style={styles.progressBarTrack}>
                            <View style={[styles.progressBarFill, { width: `${subtaskPercent}%` }]} />
                        </View>

                        {/* Checklist Items */}
                        {subtasks.length === 0 ? (
                            <Text style={styles.emptyChecklistText}>No checklist items added for this task.</Text>
                        ) : (
                            subtasks.map((st) => {
                                const canToggle = canUserToggleSubtask(st);
                                const assigneeObj = assignees.find((a) => a.id === st.assigneeId);
                                const isMySubtask = st.assigneeId === currentUser?.id;
                                return (
                                    <View key={st.id} style={styles.subtaskCheckRow}>
                                        <TouchableOpacity
                                            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}
                                            onPress={() => handleToggleSubtask(st)}
                                            activeOpacity={canToggle ? 0.7 : 0.9}
                                        >
                                            <Text style={[styles.checkboxIcon, !canToggle && { opacity: 0.5 }]}>
                                                {st.isCompleted ? '☑️' : '⬜'}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.subtaskCheckText,
                                                    st.isCompleted && styles.subtaskCheckTextDone,
                                                    !canToggle && { color: '#71717a' },
                                                ]}
                                            >
                                                {st.title}
                                            </Text>
                                            {st.assigneeId && (
                                                <View style={[
                                                    styles.subtaskOwnerBadge,
                                                    isMySubtask ? styles.subtaskOwnerBadgeYou : styles.subtaskOwnerBadgeOther
                                                ]}>
                                                    <Text style={[
                                                        styles.subtaskOwnerText,
                                                        isMySubtask ? styles.subtaskOwnerTextYou : styles.subtaskOwnerTextOther
                                                    ]}>
                                                        {isMySubtask ? '👤 Your Subtask' : (assigneeObj ? `🔒 ${assigneeObj.fullName.split(' ')[0]}` : '🔒 Assigned')}
                                                    </Text>
                                                </View>
                                            )}
                                        </TouchableOpacity>

                                        {/* PM can delete subtask */}
                                        {isManagerOrAdmin && !isWatcherOnly && (
                                            <TouchableOpacity onPress={() => handleDeleteSubtask(st.id)}>
                                                <Text style={styles.deleteSubtaskBtn}>✕</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                );
                            })
                        )}

                        {/* PM Add Subtask */}
                        {isManagerOrAdmin && !isWatcherOnly && (
                            <View style={[styles.row, { marginTop: 14 }]}>
                                <TextInput
                                    style={[styles.input, styles.flex1]}
                                    placeholder="Add checklist item..."
                                    placeholderTextColor="#a1a1aa"
                                    value={newSubtaskTitle}
                                    onChangeText={setNewSubtaskTitle}
                                    onFocus={() => {
                                        isSubtaskFocusedRef.current = true;
                                        scrollSubtaskToView();
                                    }}
                                    onBlur={() => {
                                        isSubtaskFocusedRef.current = false;
                                    }}
                                    returnKeyType="done"
                                    onSubmitEditing={handleAddSubtask}
                                />
                                <TouchableOpacity
                                    style={styles.addSubtaskBtn}
                                    onPress={handleAddSubtask}
                                    disabled={addingSubtask}
                                >
                                    <Text style={styles.addSubtaskBtnText}>+ Add</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>

                    {/* Bottom Action Bar for PM */}
                    {isManagerOrAdmin && !isWatcherOnly && (
                        <View style={styles.bottomBar}>
                            <TouchableOpacity
                                style={styles.saveBtn}
                                onPress={handleSaveTaskDetails}
                                disabled={saving}
                                activeOpacity={0.8}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                    <Text style={styles.saveBtnText}>Save Task Changes</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* Creator Only: Delete Task Action */}
                    {isTaskCreator && (
                        <View style={styles.bottomBar}>
                            <TouchableOpacity
                                style={styles.deleteTaskBtn}
                                onPress={handleDeleteTask}
                                disabled={deletingTask}
                                activeOpacity={0.8}
                            >
                                {deletingTask ? (
                                    <ActivityIndicator color="#dc2626" size="small" />
                                ) : (
                                    <Text style={styles.deleteTaskBtnText}>🗑️ Delete Task (Creator Only)</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    navBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    backButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    backChevron: {
        fontSize: 22,
        fontWeight: 'bold',
        color: colors.textPrimary,
        marginTop: -2,
    },
    navTitle: {
        fontSize: 16,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    modeBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    modeBadgePm: {
        backgroundColor: '#18181b',
    },
    modeBadgeReadOnly: {
        backgroundColor: '#f4f4f5',
        borderWidth: 1,
        borderColor: colors.border,
    },
    modeBadgeText: {
        fontSize: 10,
        fontWeight: '800',
    },
    modeBadgeTextPm: {
        color: '#ffffff',
    },
    modeBadgeTextReadOnly: {
        color: colors.textSecondary,
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
        gap: 14,
        paddingBottom: 40,
    },
    loadingBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: colors.surfaceSubtle,
        padding: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    loadingBannerText: {
        fontSize: 12,
        color: colors.textMuted,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    taskCodeBadge: {
        fontSize: 12,
        fontWeight: '800',
        color: colors.textMuted,
        letterSpacing: 0.5,
    },
    projectTag: {
        backgroundColor: colors.surfaceSubtle,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: colors.border,
    },
    projectTagText: {
        fontSize: 10,
        fontWeight: '800',
        color: colors.textSecondary,
    },
    prioBadge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    prioText: {
        fontSize: 11,
        fontWeight: '700',
    },
    fieldLabel: {
        color: colors.textSecondary,
        fontSize: 11,
        fontWeight: '700',
        marginBottom: 6,
        marginTop: 12,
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
        paddingHorizontal: 12,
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
        fontSize: 12,
        fontWeight: '600',
    },
    chipTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    subCardBox: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        padding: 12,
        marginTop: 10,
    },
    stepTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 4,
    },
    stepBadge: {
        backgroundColor: colors.primary,
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '800',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    stepTitle: {
        fontSize: 12,
        fontWeight: '800',
        color: colors.textPrimary,
        letterSpacing: 0.5,
    },
    stepExplainer: {
        fontSize: 11,
        color: colors.textMuted,
        marginBottom: 8,
    },
    quickDateRow: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 8,
    },
    quickDateBtn: {
        paddingHorizontal: 8,
        paddingVertical: 5,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    quickDateBtnActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    quickDateText: {
        fontSize: 11,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    quickDateTextActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    loadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 6,
    },
    loadingText: {
        fontSize: 11,
        color: colors.textMuted,
    },
    dropdownToggleText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    dropdownArrow: {
        fontSize: 11,
        color: colors.textSecondary,
        fontWeight: '700',
    },
    dropdownListContainer: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        marginTop: 6,
        padding: 6,
    },
    dropdownSearchInput: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        fontSize: 12,
        color: colors.textPrimary,
        marginBottom: 6,
    },
    dropdownItemRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 7,
        paddingHorizontal: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#f4f4f5',
    },
    dropdownItemSelected: {
        backgroundColor: '#f4f4f5',
    },
    dropdownItemDisabled: {
        opacity: 0.5,
    },
    dropdownItemLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    statusDotGreen: {
        backgroundColor: '#16a34a',
    },
    statusDotRed: {
        backgroundColor: '#dc2626',
    },
    memberName: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    memberSub: {
        fontSize: 10,
        color: colors.textMuted,
        marginTop: 1,
    },
    checkIconText: {
        fontSize: 14,
    },
    selectedTagsContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 8,
    },
    selectedTag: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 16,
        paddingHorizontal: 10,
        paddingVertical: 4,
        gap: 6,
    },
    selectedTagText: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    selectedTagRemove: {
        fontSize: 11,
        fontWeight: '800',
        color: '#b91c1c',
        marginLeft: 2,
    },
    readOnlyBanner: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        padding: 10,
        marginBottom: 10,
    },
    readOnlyBannerText: {
        fontSize: 11,
        color: colors.textSecondary,
        lineHeight: 16,
    },
    taskTitleStatic: {
        fontSize: 17,
        fontWeight: '800',
        color: colors.textPrimary,
        marginBottom: 6,
    },
    taskDescStatic: {
        fontSize: 13,
        color: colors.textSecondary,
        lineHeight: 18,
        marginBottom: 12,
    },
    tilesRow: {
        flexDirection: 'row',
        gap: 8,
        marginVertical: 8,
    },
    tile: {
        flex: 1,
        backgroundColor: colors.surfaceSubtle,
        padding: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    tileLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: colors.textMuted,
        textTransform: 'uppercase',
    },
    tileValue: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textPrimary,
        marginTop: 2,
    },
    detailUserPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    miniAvatar: {
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    miniAvatarText: {
        color: '#ffffff',
        fontSize: 9,
        fontWeight: '800',
    },
    detailUserName: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    detailUserSub: {
        fontSize: 9,
        color: colors.textMuted,
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: colors.textPrimary,
    },
    percentText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    progressBarTrack: {
        height: 5,
        backgroundColor: colors.borderSubtle,
        borderRadius: 3,
        overflow: 'hidden',
        marginVertical: 10,
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: colors.primary,
        borderRadius: 3,
    },
    emptyChecklistText: {
        fontSize: 12,
        color: colors.textMuted,
        fontStyle: 'italic',
        paddingVertical: 8,
    },
    subtaskCheckRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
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
    deleteSubtaskBtn: {
        color: '#b91c1c',
        fontWeight: 'bold',
        padding: 4,
        fontSize: 13,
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
    bottomBar: {
        marginTop: 6,
    },
    saveBtn: {
        backgroundColor: colors.primary,
        paddingVertical: 13,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    saveBtnText: {
        color: colors.primaryText,
        fontSize: 14,
        fontWeight: '700',
    },
    subtaskOwnerBadge: {
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
    },
    subtaskOwnerBadgeYou: {
        backgroundColor: '#dbeafe',
    },
    subtaskOwnerBadgeOther: {
        backgroundColor: '#f4f4f5',
    },
    subtaskOwnerText: {
        fontSize: 10,
        fontWeight: '600',
    },
    subtaskOwnerTextYou: {
        color: '#1d4ed8',
    },
    subtaskOwnerTextOther: {
        color: '#71717a',
    },
    modeBadgeWatcher: {
        backgroundColor: '#fef3c7',
        borderColor: '#fde68a',
    },
    modeBadgeTextWatcher: {
        color: '#92400e',
    },
    deleteTaskBtn: {
        backgroundColor: '#fef2f2',
        borderWidth: 1,
        borderColor: '#fecaca',
        paddingVertical: 13,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    deleteTaskBtnText: {
        color: '#dc2626',
        fontSize: 14,
        fontWeight: '700',
    },
    dropdownContainer: {
        marginBottom: 12,
    },
    dropdownToggleBtn: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginTop: 4,
    },
    dropdownTriggerActive: {
        borderColor: colors.textPrimary,
    },
    dropdownSubtext: {
        fontSize: 10.5,
        color: colors.textMuted,
        marginTop: 2,
    },
    standaloneBadge: {
        backgroundColor: '#f4f4f5',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        marginRight: 8,
        borderWidth: 1,
        borderColor: '#e4e4e7',
    },
    standaloneBadgeText: {
        color: '#52525b',
        fontSize: 9.5,
        fontWeight: '800',
    },
    projectCodeBadge: {
        backgroundColor: '#09090b',
        paddingHorizontal: 7,
        paddingVertical: 2.5,
        borderRadius: 5,
        marginRight: 8,
    },
    projectCodeBadgeText: {
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '800',
    },
});

