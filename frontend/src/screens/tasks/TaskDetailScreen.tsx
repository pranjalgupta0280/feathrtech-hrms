import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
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
        <SafeAreaView className="flex-1 bg-[#FFFFFF]">
            {/* Top Navigation Bar */}
            <View className="flex-row items-center justify-between px-[16px] py-[12px] bg-[#FFFFFF] border-[#E4E4E7] border-b">
                <TouchableOpacity
                    className="flex-row items-center gap-[6px]"
                    onPress={() => navigation.goBack()}
                    activeOpacity={0.7}
                >
                    <Text className="mt-[-2px] text-[22px] font-bold text-[#09090B]">‹</Text>
                    <Text className="text-[16px] font-extrabold text-[#09090B]">Task Details</Text>
                </TouchableOpacity>

                {/* Role Mode Pill */}
                <View className={`px-[8px] py-[3px] rounded-[6px] ${isWatcherOnly ? 'bg-[#f4f4f5] border border-[#e4e4e7]' : (isManagerOrAdmin ? 'bg-[#e0f2fe] border border-[#bae6fd]' : 'bg-[#fef3c7] border border-[#fde68a]')}`}>
                    <Text className={`text-[10px] font-bold ${isWatcherOnly ? 'text-[#52525b]' : (isManagerOrAdmin ? 'text-[#0369a1]' : 'text-[#92400e]')}`}>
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
                    className="flex-1"
                    contentContainerClassName="p-[16px] pb-[40px]"
                    contentContainerStyle={[
                        { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 120 : 160 }
                    ]}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {loadingDetail && (
                        <View className="flex-row items-center p-[8px] gap-[8px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7]">
                            <ActivityIndicator size="small" color="#09090b" />
                            <Text className="text-[12px] text-[#71717A]">Refreshing latest task data...</Text>
                        </View>
                    )}

                    {/* Top Task Header Card */}
                    <View className="p-[16px] bg-[#FFFFFF] rounded-[14px] border border-[#E4E4E7]">
                        <View className="flex-row items-center justify-between mb-[10px]">
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <Text className="text-[12px] font-extrabold text-[#71717A] tracking-[0.5px]">{task.taskCode || 'TK-TASK'}</Text>
                                {task.project && (
                                    <View className="px-[8px] py-[3px] bg-[#F9FAFB] rounded-[4px] border border-[#E4E4E7]">
                                        <Text className="text-[10px] font-extrabold text-[#52525B]">{task.project.code}</Text>
                                    </View>
                                )}
                            </View>

                            <View className="px-[8px] py-[3px] rounded-[6px]" style={{ backgroundColor: getPriorityStyle(isManagerOrAdmin ? priority : task.priority).bg }}>
                                <Text className="text-[11px] font-bold" style={{ color: getPriorityStyle(isManagerOrAdmin ? priority : task.priority).text }}>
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
                                <Text className="mt-[12px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">TASK TITLE *</Text>
                                <TextInput
                                    className="px-[12px] py-[9px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7] text-[13px] text-[#09090B]"
                                    value={title}
                                    onChangeText={setTitle}
                                    placeholder="Task title..."
                                    placeholderTextColor="#a1a1aa"
                                />

                                {/* Description Edit */}
                                <Text className="mt-[12px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">DESCRIPTION</Text>
                                <TextInput
                                    className="px-[12px] py-[9px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7] text-[13px] text-[#09090B]" style={{ height: 75 }}
                                    value={description}
                                    onChangeText={setDescription}
                                    placeholder="Task deliverables and scope..."
                                    placeholderTextColor="#a1a1aa"
                                    multiline
                                />

                                {/* 3. Project Dropdown (Standalone or Project Code) */}
                                <Text className="mt-[12px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">PROJECT</Text>
                                <View className="mb-[12px]">
                                    <TouchableOpacity
                                        className={`flex-row items-center justify-between p-[12px] bg-[#f9fafb] rounded-[10px] border ${projectDropdownOpen ? 'border-[#09090b]' : 'border-[#e4e4e7]'}`}
                                        onPress={() => {
                                            if (!projectDropdownOpen) {
                                                fetchProjects();
                                            }
                                            setProjectDropdownOpen(!projectDropdownOpen);
                                        }}
                                        activeOpacity={0.8}
                                    >
                                        <View style={{ flex: 1, marginRight: 8 }}>
                                            <Text className="text-[12px] font-semibold text-[#09090B]">
                                                {selectedProject
                                                    ? `[${selectedProject.code}] ${selectedProject.name}`
                                                    : ' Standalone (No Project)'}
                                            </Text>
                                            <Text className="mt-[2px] text-[10.5px] text-[#71717A]">
                                                {selectedProject
                                                    ? 'Project-scoped task • Assignees filtered to project team'
                                                    : 'Independent task • Available across organization'}
                                            </Text>
                                        </View>
                                        {/* <Text className="text-[11px] font-bold text-[#52525B]">
                                                                           {projectDropdownOpen ? '▲ Close' : '▼ Select'}
                                                                       </Text> */}
                                    </TouchableOpacity>

                                    {projectDropdownOpen && (
                                        <View className="p-[6px] mt-[6px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]">
                                            {projects.length > 4 && (
                                                <TextInput
                                                    className="px-[10px] py-[6px] mb-[6px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] text-[12px] text-[#09090B]"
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
                                                    className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${taskProjectId === '' ? 'bg-[#f4f4f5]' : ''}`}
                                                    onPress={() => {
                                                        setTaskProjectId('');
                                                        setSelectedAssignees([]);
                                                        fetchAssigneeAvailability(dueDate, '');
                                                        setProjectDropdownOpen(false);
                                                    }}
                                                    activeOpacity={0.7}
                                                >
                                                    <View className="flex-1 flex-row items-center gap-[8px]">
                                                        <View className="px-[6px] py-[2px] mr-[8px] bg-[#f4f4f5] rounded-[4px] border border-[#e4e4e7]">
                                                            <Text className="text-[9.5px] font-extrabold text-[#52525b]">STANDALONE</Text>
                                                        </View>
                                                        <View style={{ flex: 1 }}>
                                                            <Text className="text-[12px] font-bold text-[#09090B]">Standalone</Text>
                                                            <Text className="mt-[1px] text-[10px] text-[#71717A]">No project association</Text>
                                                        </View>
                                                    </View>
                                                    {/* <Text className="text-[14px]">
                                                                           {taskProjectId === '' ? '☑️' : '⬜'}
                                                                       </Text> */}
                                                </TouchableOpacity>

                                                {/* Option 2..N: Project Codes */}
                                                {filteredProjects.map((p) => {
                                                    const isSelected = taskProjectId === p.id;
                                                    return (
                                                        <TouchableOpacity
                                                            key={p.id}
                                                            className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${isSelected ? 'bg-[#f4f4f5]' : ''}`}
                                                            onPress={() => {
                                                                setTaskProjectId(p.id);
                                                                setSelectedAssignees([]);
                                                                fetchAssigneeAvailability(dueDate, p.id);
                                                                setProjectDropdownOpen(false);
                                                            }}
                                                            activeOpacity={0.7}
                                                        >
                                                            <View className="flex-1 flex-row items-center gap-[8px]">
                                                                <View className="px-[7px] py-[2.5px] mr-[8px] bg-[#09090b] rounded-[5px]">
                                                                    <Text className="text-[10px] font-extrabold text-[#ffffff]">{p.code}</Text>
                                                                </View>
                                                                <View style={{ flex: 1 }}>
                                                                    <Text className="text-[12px] font-bold text-[#09090B]" numberOfLines={1}>{p.name}</Text>
                                                                    <Text className="mt-[1px] text-[10px] text-[#71717A]">Code: {p.code}</Text>
                                                                </View>
                                                            </View>
                                                            {/* <Text className="text-[14px]">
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
                                <Text className="mt-[12px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">STATUS</Text>
                                <View className="flex-row flex-wrap mb-[4px] gap-[6px]">
                                    {COLUMNS.map((col) => (
                                        <TouchableOpacity
                                            key={col}
                                            className={`px-[12px] py-[7px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] ${status === col ? 'bg-[#09090B] border-[#09090B]' : ''}`}
                                            onPress={() => setStatus(col)}
                                        >
                                            <Text className={`text-[12px] font-semibold text-[#52525B] ${status === col ? 'font-bold text-[#ffffff]' : ''}`}>
                                                {col}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>

                                {/* Priority Selector */}
                                <Text className="mt-[12px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">PRIORITY</Text>
                                <View className="flex-row flex-wrap mb-[4px] gap-[6px]">
                                    {['Low', 'Medium', 'High', 'Critical'].map((p) => (
                                        <TouchableOpacity
                                            key={p}
                                            className={`px-[12px] py-[7px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] ${priority === p ? 'bg-[#09090B] border-[#09090B]' : ''}`}
                                            onPress={() => setPriority(p)}
                                        >
                                            <Text className={`text-[12px] font-semibold text-[#52525B] ${priority === p ? 'font-bold text-[#ffffff]' : ''}`}>
                                                {p}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>

                                {/* Due Date & Availability */}
                                <View className="p-[12px] mt-[10px] bg-[#F9FAFB] rounded-[12px] border border-[#E4E4E7]">
                                    <View className="flex-row items-center mb-[4px] gap-[6px]">
                                        <Text className="px-[6px] py-[2px] bg-[#09090B] rounded-[4px] text-[10px] font-extrabold text-[#ffffff]">DEADLINE</Text>
                                        <Text className="text-[12px] font-extrabold text-[#09090B] tracking-[0.5px]">TARGET DUE DATE *</Text>
                                    </View>
                                    <Text className="mb-[8px] text-[11px] text-[#71717A]">
                                        Team availability is verified against this date to ensure all assignees are free.
                                    </Text>

                                    <View className="flex-row mb-[8px] gap-[6px]">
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
                                                    className={`px-[8px] py-[5px] rounded-[6px] border ${isSelected ? 'bg-[#09090B] border-[#09090B]' : 'bg-[#F4F4F5] border-[#E4E4E7]'
                                                        }`}
                                                    onPress={() => {
                                                        setDueDate(calculated);
                                                        fetchAssigneeAvailability(calculated);
                                                    }}
                                                >
                                                        <Text className={`text-[11px] ${isSelected ? 'font-bold text-[#ffffff]' : 'font-semibold text-[#52525B]'}`}>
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
                                        <View className="flex-row items-center mt-[6px] gap-[6px]">
                                            <ActivityIndicator size="small" color="#09090b" />
                                            <Text className="text-[11px] text-[#71717A]">Verifying availability for {dueDate}...</Text>
                                        </View>
                                    )}
                                </View>

                                {/* Multiple Assignees (Editable, up to 10) */}
                                <View className="p-[12px] mt-[10px] bg-[#F9FAFB] rounded-[12px] border border-[#E4E4E7]" style={{ marginTop: 12 }}>
                                    <View className="flex-row items-center mb-[4px] gap-[6px]">
                                        <Text className="px-[6px] py-[2px] bg-[#09090B] rounded-[4px] text-[10px] font-extrabold text-[#ffffff]">ASSIGNEES</Text>
                                        <Text className="text-[12px] font-extrabold text-[#09090B] tracking-[0.5px]">
                                            ASSIGNEES ({assignees.length}/10 SELECTED) *
                                        </Text>
                                    </View>

                                    <TouchableOpacity
                                        className="flex-row items-center justify-between px-[12px] py-[10px] mt-[4px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]"
                                        onPress={() => setAssigneeDropdownOpen(!assigneeDropdownOpen)}
                                        activeOpacity={0.8}
                                    >
                                        <Text className="text-[12px] font-semibold text-[#09090B]">
                                            👤 {assignees.length > 0
                                                ? `${assignees.length} Assignee(s) Selected (Max 10)`
                                                : 'Select Assignees (Must be free on due date)'}
                                        </Text>
                                        <Text className="text-[11px] font-bold text-[#52525B]">
                                            {assigneeDropdownOpen ? '▲ Close' : '▼ Modify'}
                                        </Text>
                                    </TouchableOpacity>

                                    {assigneeDropdownOpen && (
                                        <View className="p-[6px] mt-[6px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]">
                                            <TextInput
                                                className="px-[10px] py-[6px] mb-[6px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] text-[12px] text-[#09090B]"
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
                                                            className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${!isFree ? 'opacity-40' : ''} ${isSelected ? 'bg-[#f4f4f5]' : ''}`}
                                                            onPress={() => handleToggleAssignee(u)}
                                                        >
                                                            <View className="flex-1 flex-row items-center gap-[8px]">
                                                                <View
                                                                    className={`w-[8px] h-[8px] rounded-[4px] mr-[8px] ${isFree ? 'bg-[#16a34a]' : 'bg-[#dc2626]'}`}
                                                                />
                                                                <View>
                                                                    <Text className="text-[12px] font-bold text-[#09090B]">{u.fullName}</Text>
                                                                    <Text className="mt-[1px] text-[10px] text-[#71717A]">
                                                                        {u.designation || u.department || 'Member'}
                                                                        {isFree ? ' • 🟢 Free' : ` • 🔴 On Leave`}
                                                                    </Text>
                                                                </View>
                                                            </View>
                                                            <Text className="text-[14px]">
                                                                {isSelected ? '☑️' : (isFree ? '⬜' : '🚫')}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </ScrollView>
                                        </View>
                                    )}

                                    <View className="flex-row flex-wrap mt-[8px] gap-[6px]">
                                        {assignees.map((a) => (
                                            <View key={a.id} className="flex-row items-center px-[10px] py-[4px] gap-[6px] bg-[#FFFFFF] rounded-[16px] border border-[#E4E4E7]">
                                                <Text className="text-[11px] font-semibold text-[#09090B]">👤 {a.fullName}</Text>
                                                <TouchableOpacity onPress={() => handleToggleAssignee(a)}>
                                                    <Text className="ml-[2px] text-[11px] font-extrabold text-[#b91c1c]">✕</Text>
                                                </TouchableOpacity>
                                            </View>
                                        ))}
                                    </View>
                                </View>

                                {/* Watchers (Editable, up to 10) */}
                                <View className="p-[12px] mt-[10px] bg-[#F9FAFB] rounded-[12px] border border-[#E4E4E7]" style={{ marginTop: 12 }}>
                                    <View className="flex-row items-center mb-[4px] gap-[6px]">
                                        <Text className="px-[6px] py-[2px] bg-[#09090B] rounded-[4px] text-[10px] font-extrabold text-[#ffffff]" style={{ backgroundColor: '#3f3f46' }}>WATCHERS</Text>
                                        <Text className="text-[12px] font-extrabold text-[#09090B] tracking-[0.5px]">
                                            WATCHERS ({watchers.length}/10 SELECTED)
                                        </Text>
                                    </View>

                                    <TouchableOpacity
                                        className="flex-row items-center justify-between px-[12px] py-[10px] mt-[4px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]"
                                        onPress={() => setWatcherDropdownOpen(!watcherDropdownOpen)}
                                        activeOpacity={0.8}
                                    >
                                        <Text className="text-[12px] font-semibold text-[#09090B]">
                                            👁️ {watchers.length > 0
                                                ? `${watchers.length} Watcher(s) Selected (Max 10)`
                                                : 'Add Watchers (Optional, Max 10)'}
                                        </Text>
                                        <Text className="text-[11px] font-bold text-[#52525B]">
                                            {watcherDropdownOpen ? '▲ Close' : '▼ Modify'}
                                        </Text>
                                    </TouchableOpacity>

                                    {watcherDropdownOpen && (
                                        <View className="p-[6px] mt-[6px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]">
                                            <TextInput
                                                className="px-[10px] py-[6px] mb-[6px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] text-[12px] text-[#09090B]"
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
                                                            className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${isSelected ? 'bg-[#f4f4f5]' : ''}`}
                                                            onPress={() => handleToggleWatcher(u)}
                                                        >
                                                            <View className="flex-1 flex-row items-center gap-[8px]">
                                                                <Text style={{ fontSize: 13 }}>👁️</Text>
                                                                <View>
                                                                    <Text className="text-[12px] font-bold text-[#09090B]">{u.fullName}</Text>
                                                                    <Text className="mt-[1px] text-[10px] text-[#71717A]">{u.department || 'Watcher'}</Text>
                                                                </View>
                                                            </View>
                                                            <Text className="text-[14px]">
                                                                {isSelected ? '☑️' : '⬜'}
                                                            </Text>
                                                        </TouchableOpacity>
                                                    );
                                                })}
                                            </ScrollView>
                                        </View>
                                    )}

                                    <View className="flex-row flex-wrap mt-[8px] gap-[6px]">
                                        {watchers.map((w) => (
                                            <View key={w.id} className="flex-row items-center px-[10px] py-[4px] gap-[6px] bg-[#FFFFFF] rounded-[16px] border border-[#E4E4E7]">
                                                <Text className="text-[11px] font-semibold text-[#09090B]">👁️ {w.fullName}</Text>
                                                <TouchableOpacity onPress={() => handleToggleWatcher(w)}>
                                                    <Text className="ml-[2px] text-[11px] font-extrabold text-[#b91c1c]">✕</Text>
                                                </TouchableOpacity>
                                            </View>
                                        ))}
                                    </View>
                                </View>

                                {/* Estimated Hours */}
                                <Text className="mt-[12px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">ESTIMATED HOURS</Text>
                                <TextInput
                                    className="px-[12px] py-[9px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7] text-[13px] text-[#09090B]"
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
                                <View className="p-[10px] mb-[10px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7]">
                                    <Text className="text-[11px] text-[#52525B] leading-[16px]">
                                        🔒 Read-Only: Only Project Managers and Admins can modify task metadata, deadline, and assignees.
                                    </Text>
                                </View>

                                {/* Title (Non-editable) */}
                                <Text className="mb-[6px] text-[17px] font-extrabold text-[#09090B]">{task.title}</Text>

                                {/* Description (Non-editable) */}
                                {task.description ? (
                                    <Text className="mb-[12px] text-[13px] text-[#52525B] leading-[18px]">{task.description}</Text>
                                ) : null}

                                {/* Metric Tiles */}
                                <View className="flex-row my-[8px] gap-[8px]">
                                    <View className="flex-1 p-[10px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7]">
                                        <Text className="text-[10px] font-bold text-[#71717A]">Status</Text>
                                        <Text className="mt-[2px] text-[12px] font-bold text-[#09090B]">{task.status || 'To Do'}</Text>
                                    </View>
                                    <View className="flex-1 p-[10px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7]">
                                        <Text className="text-[10px] font-bold text-[#71717A]">Due Date</Text>
                                        {(() => {
                                            const isOverdue = Boolean(task.dueDate && task.dueDate < getFormattedDate(0) && task.status !== 'Done');
                                            return (
                                                <Text className={`mt-[2px] text-[12px] font-bold ${isOverdue ? 'text-red-600 font-extrabold' : 'text-[#09090B]'}`}>
                                                    {task.dueDate ? (isOverdue ? `⚠️ ${task.dueDate} (Overdue)` : `📅 ${task.dueDate}`) : 'None'}
                                                </Text>
                                            );
                                        })()}
                                    </View>
                                    <View className="flex-1 p-[10px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7]">
                                        <Text className="text-[10px] font-bold text-[#71717A]">Estimated</Text>
                                        <Text className="mt-[2px] text-[12px] font-bold text-[#09090B]">{task.estimatedHours || 0} hrs</Text>
                                    </View>
                                </View>

                                {/* Assignees (Read-Only List) */}
                                <Text className="mt-[12px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]" style={{ marginTop: 12 }}>
                                    ASSIGNED TEAM ({assignees.length})
                                </Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                    {assignees.map((a) => (
                                        <View key={a.id} className="flex-row items-center px-[10px] py-[6px] gap-[6px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7]">
                                            <View className="items-center justify-center w-[22px] h-[22px] bg-[#09090B] rounded-[11px]">
                                                <Text className="text-[9px] font-extrabold text-[#ffffff]">
                                                    {a.fullName.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()}
                                                </Text>
                                            </View>
                                            <View>
                                                <Text className="text-[11px] font-bold text-[#09090B]">{a.fullName}</Text>
                                                <Text className="text-[9px] text-[#71717A]">{a.designation || a.department || 'Assignee'}</Text>
                                            </View>
                                        </View>
                                    ))}
                                </View>

                                {/* Watchers (Read-Only List) */}
                                {watchers.length > 0 && (
                                    <>
                                        <Text className="mt-[12px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]" style={{ marginTop: 8 }}>
                                            WATCHERS ({watchers.length})
                                        </Text>
                                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                            {watchers.map((w) => (
                                                <View key={w.id} className="flex-row items-center px-[10px] py-[6px] gap-[6px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7]">
                                                    <Text style={{ fontSize: 13 }}>👁️</Text>
                                                    <View>
                                                        <Text className="text-[11px] font-bold text-[#09090B]">{w.fullName}</Text>
                                                        <Text className="text-[9px] text-[#71717A]">{w.department || 'Watcher'}</Text>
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
                    <View className="p-[16px] bg-[#FFFFFF] rounded-[14px] border border-[#E4E4E7]">
                        <View className="flex-row items-center justify-between mb-[10px]">
                            <Text className="text-[14px] font-extrabold text-[#09090B]">
                                Checklist Deliverables ({completedSubtasksCount}/{subtasks.length})
                            </Text>
                            <Text className="text-[12px] font-bold text-[#52525B]">{subtaskPercent}% Done</Text>
                        </View>

                        {/* Progress Bar */}
                        <View className="my-[10px] h-[5px] bg-[#F4F4F5] rounded-[3px] overflow-hidden">
                            <View className="h-full bg-[#18181B] rounded-[3px]" style={{ width: `${subtaskPercent}%` }} />
                        </View>

                        {/* Checklist Items */}
                        {subtasks.length === 0 ? (
                            <Text className="py-[8px] text-[12px] text-[#71717A]">No checklist items added for this task.</Text>
                        ) : (
                            subtasks.map((st) => {
                                const canToggle = canUserToggleSubtask(st);
                                const assigneeObj = assignees.find((a) => a.id === st.assigneeId);
                                const isMySubtask = st.assigneeId === currentUser?.id;
                                return (
                                    <View key={st.id} className="flex-row items-center justify-between py-[10px] border-[#F4F4F5] border-b">
                                        <TouchableOpacity
                                            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}
                                            onPress={() => handleToggleSubtask(st)}
                                            activeOpacity={canToggle ? 0.7 : 0.9}
                                        >
                                            <Text className="text-[16px]" style={[!canToggle && { opacity: 0.5 }].filter(Boolean)}>
                                                {st.isCompleted ? '☑️' : '⬜'}
                                            </Text>
                                            <Text
                                                className={`text-[13px] font-medium ${st.isCompleted ? 'line-through text-[#71717a]' : !canToggle ? 'text-[#71717a]' : 'text-[#09090b]'}`}
                                            >
                                                {st.title}
                                            </Text>
                                            {st.assigneeId && (
                                                <View className={`px-[6px] py-[2px] rounded-[4px] ${isMySubtask ? 'bg-[#e0f2fe]' : 'bg-[#f4f4f5]'}`}>
                                                    <Text className={`text-[9.5px] font-extrabold ${isMySubtask ? 'text-[#0369a1]' : 'text-[#52525b]'}`}>
                                                        {isMySubtask ? '👤 Your Subtask' : (assigneeObj ? `🔒 ${assigneeObj.fullName.split(' ')[0]}` : '🔒 Assigned')}
                                                    </Text>
                                                </View>
                                            )}
                                        </TouchableOpacity>

                                        {/* PM can delete subtask */}
                                        {isManagerOrAdmin && !isWatcherOnly && (
                                            <TouchableOpacity onPress={() => handleDeleteSubtask(st.id)}>
                                                <Text className="p-[4px] text-[13px] font-bold text-[#b91c1c]">✕</Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                );
                            })
                        )}

                        {/* PM Add Subtask */}
                        {isManagerOrAdmin && !isWatcherOnly && (
                            <View className="flex-row gap-[8px]" style={{ marginTop: 14 }}>
                                <TextInput
                                    className="flex-1 bg-[#F9FAFB] border border-[#E4E4E7] rounded-[10px] px-[12px] py-[9px] text-[13px] text-[#09090B]"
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
                                    className="items-center justify-center px-[14px] bg-[#09090B] rounded-[10px]"
                                    onPress={handleAddSubtask}
                                    disabled={addingSubtask}
                                >
                                    <Text className="text-[12px] font-bold text-[#FFFFFF]">+ Add</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>

                    {/* Bottom Action Bar for PM */}
                    {isManagerOrAdmin && !isWatcherOnly && (
                        <View className="mt-[6px]">
                            <TouchableOpacity
                                className="items-center justify-center py-[13px] bg-[#09090B] rounded-[10px]"
                                onPress={handleSaveTaskDetails}
                                disabled={saving}
                                activeOpacity={0.8}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                    <Text className="text-[14px] font-bold text-[#FFFFFF]">Save Task Changes</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* Creator Only: Delete Task Action */}
                    {isTaskCreator && (
                        <View className="mt-[6px]">
                            <TouchableOpacity
                                className="items-center justify-center py-[13px] bg-[#fef2f2] rounded-[10px] border border-[#fecaca]"
                                onPress={handleDeleteTask}
                                disabled={deletingTask}
                                activeOpacity={0.8}
                            >
                                {deletingTask ? (
                                    <ActivityIndicator color="#dc2626" size="small" />
                                ) : (
                                    <Text className="text-[14px] font-bold text-[#dc2626]">🗑️ Delete Task (Creator Only)</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}
