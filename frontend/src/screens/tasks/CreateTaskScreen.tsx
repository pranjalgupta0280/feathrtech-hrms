import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../api/client';
import { hasPermission } from '../../utils/permissions';
import DatePickerField from '../../components/DatePickerField';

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
    createdById?: string;
    pmId?: string;
}

interface DraftSubtask {
    title: string;
    assigneeId?: string;
    children?: DraftSubtask[];
}

const getFormattedDate = (daysAhead: number = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
};

const countDraftSubtasks = (list: DraftSubtask[]): number => {
    let count = 0;
    for (const item of list) {
        count += 1;
        if (item.children?.length) count += countDraftSubtasks(item.children);
    }
    return count;
};

const addChildDraftAtPath = (list: DraftSubtask[], path: number[], titleText: string): DraftSubtask[] => {
    const [idx, ...rest] = path;
    return list.map((item, i) => {
        if (i !== idx) return item;
        if (rest.length === 0) {
            return { ...item, children: [...(item.children || []), { title: titleText }] };
        }
        return { ...item, children: addChildDraftAtPath(item.children || [], rest, titleText) };
    });
};

const removeDraftAtPath = (list: DraftSubtask[], path: number[]): DraftSubtask[] => {
    const [idx, ...rest] = path;
    if (rest.length === 0) {
        return list.filter((_, i) => i !== idx);
    }
    return list.map((item, i) =>
        i === idx ? { ...item, children: removeDraftAtPath(item.children || [], rest) } : item
    );
};

export default function CreateTaskScreen({ navigation, route }: { navigation: any; route?: any }) {
    const initialUser = route?.params?.user || null;
    const initialProjectId = route?.params?.projectId || '';

    const [currentUser, setCurrentUser] = useState<any>(initialUser);
    const [projects, setProjects] = useState<ProjectItem[]>([]);

    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [taskProjectId, setTaskProjectId] = useState<string>(initialProjectId);
    const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
    const [projectSearchQuery, setProjectSearchQuery] = useState('');
    const [priority, setPriority] = useState('Medium');
    const [estimatedHours, setEstimatedHours] = useState('8');
    const [creatingTask, setCreatingTask] = useState(false);

    // Due Date & Availability
    const [dueDate, setDueDate] = useState<string>(getFormattedDate(3));
    const [loadingAvailability, setLoadingAvailability] = useState(false);

    // Assignees (up to 10)
    const [assigneeList, setAssigneeList] = useState<UserBrief[]>([]);
    const [selectedAssignees, setSelectedAssignees] = useState<UserBrief[]>(
        initialUser
            ? [
                  {
                      id: initialUser.id,
                      fullName: initialUser.fullName,
                      role: initialUser.role,
                      department: initialUser.department,
                      isFree: true,
                  },
              ]
            : []
    );
    const [assigneeDropdownOpen, setAssigneeDropdownOpen] = useState(false);
    const [assigneeSearchQuery, setAssigneeSearchQuery] = useState('');

    // Watchers (up to 10)
    const [watcherList, setWatcherList] = useState<UserBrief[]>([]);
    const [selectedWatchers, setSelectedWatchers] = useState<UserBrief[]>([]);
    const [watcherDropdownOpen, setWatcherDropdownOpen] = useState(false);
    const [watcherSearchQuery, setWatcherSearchQuery] = useState('');

    // Nested Subtasks Draft
    const [newSubtasks, setNewSubtasks] = useState<DraftSubtask[]>([]);
    const [subtaskInput, setSubtaskInput] = useState('');
    const [activeDraftPath, setActiveDraftPath] = useState<number[] | null>(null);
    const [nestedDraftInput, setNestedDraftInput] = useState('');

    const fetchProjects = useCallback(async () => {
        try {
            const res = await apiClient.get('/tasks/projects');
            setProjects(Array.isArray(res.data) ? res.data : []);
        } catch {
            // retain empty
        }
    }, []);

    const fetchWatchers = useCallback(async () => {
        try {
            const res = await apiClient.get('/tasks/watchers');
            setWatcherList(Array.isArray(res.data) ? res.data : []);
        } catch {
            // retain empty
        }
    }, []);

    const fetchAssigneeAvailability = useCallback(
        async (targetDate: string, targetProjectId?: string) => {
            if (!targetDate) return;
            try {
                setLoadingAvailability(true);
                const pId = targetProjectId !== undefined ? targetProjectId : taskProjectId;
                const params: Record<string, string> = { date: targetDate };
                if (pId) params.projectId = pId;
                const res = await apiClient.get('/tasks/assignees', { params });
                const data: UserBrief[] = Array.isArray(res.data) ? res.data : [];
                setAssigneeList(data);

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
        },
        [taskProjectId]
    );

    useEffect(() => {
        if (!currentUser) {
            AsyncStorage.getItem('user').then((raw) => {
                if (raw) {
                    const u = JSON.parse(raw);
                    setCurrentUser(u);
                    setSelectedAssignees((prev) =>
                        prev.length > 0
                            ? prev
                            : [
                                  {
                                      id: u.id,
                                      fullName: u.fullName,
                                      role: u.role,
                                      department: u.department,
                                      isFree: true,
                                  },
                              ]
                    );
                }
            });
        }
        fetchProjects();
        fetchWatchers();
    }, [currentUser, fetchProjects, fetchWatchers]);

    useEffect(() => {
        if (dueDate) {
            fetchAssigneeAvailability(dueDate, taskProjectId);
        }
    }, [dueDate, taskProjectId, fetchAssigneeAvailability]);

    const isManagerOrAdmin = useMemo(() => {
        if (!currentUser) return false;
        const hasManagerRole = ['Reporting Manager', 'Project Manager', 'HR Admin', 'Super Admin', 'Management'].includes(
            currentUser.role
        );
        if (hasManagerRole) return true;
        if (Array.isArray(currentUser.permissions)) {
            if (currentUser.permissions.includes('task.create') || currentUser.permissions.includes('project.create')) {
                return true;
            }
        }
        if (projects.some((p) => p.createdById === currentUser.id || p.pmId === currentUser.id)) {
            return true;
        }
        return false;
    }, [currentUser, projects]);

    const handleToggleAssignee = (user: UserBrief) => {
        if (!dueDate) {
            Alert.alert('Due Date Required', 'Please select a Due Date first to evaluate team member availability.');
            return;
        }

        const isSelected = selectedAssignees.some((a) => a.id === user.id);
        if (isSelected) {
            setSelectedAssignees((prev) => prev.filter((a) => a.id !== user.id));
            return;
        }

        if (user.isFree === false) {
            const leaveDesc = user.leaveInfo
                ? `${user.leaveInfo.type} from ${user.leaveInfo.startDate} to ${user.leaveInfo.endDate}`
                : 'an active leave';
            Alert.alert(
                'Assignee Unavailable',
                `${user.fullName} is not free on ${dueDate} (${leaveDesc}). Assignees must be available on the selected due date.`
            );
            return;
        }

        if (selectedAssignees.length >= 10) {
            Alert.alert('Limit Reached', 'You can select up to 10 assignees per task.');
            return;
        }

        const isProjectCreator = projects.some(
            (p) => p.id === taskProjectId && (p.createdById === currentUser?.id || p.pmId === currentUser?.id)
        );
        if (!isManagerOrAdmin && !isProjectCreator && user.id !== currentUser?.id && !hasPermission(currentUser, 'task.assign')) {
            Alert.alert(
                'Permission Restricted',
                'Regular employees can only assign tasks to themselves. Managers, Admins, and Project Creators can assign other team members.'
            );
            return;
        }

        setSelectedAssignees((prev) => [...prev, user]);
    };

    const handleToggleWatcher = (user: UserBrief) => {
        const isSelected = selectedWatchers.some((w) => w.id === user.id);
        if (isSelected) {
            setSelectedWatchers((prev) => prev.filter((w) => w.id !== user.id));
            return;
        }
        if (selectedWatchers.length >= 10) {
            Alert.alert('Limit Reached', 'You can select up to 10 watchers per task.');
            return;
        }
        setSelectedWatchers((prev) => [...prev, user]);
    };

    const handleAddSubtaskDraft = () => {
        if (!subtaskInput.trim()) return;
        setNewSubtasks((prev) => [...prev, { title: subtaskInput.trim() }]);
        setSubtaskInput('');
    };

    const handleAddNestedDraft = (path: number[]) => {
        if (!nestedDraftInput.trim()) return;
        setNewSubtasks((prev) => addChildDraftAtPath(prev, path, nestedDraftInput.trim()));
        setNestedDraftInput('');
        setActiveDraftPath(null);
    };

    const handleRemoveSubtaskDraft = (path: number[]) => {
        setNewSubtasks((prev) => removeDraftAtPath(prev, path));
        setActiveDraftPath(null);
    };

    const renderDraftSubtaskNode = (st: DraftSubtask, path: number[]): React.ReactNode => {
        const depth = path.length - 1;
        const pathKey = path.join('.');
        const isAddingHere = activeDraftPath?.join('.') === pathKey;
        return (
            <View key={pathKey}>
                <View
                    style={{ marginLeft: Math.min(depth, 5) * 14 }}
                    className="flex-row items-center justify-between p-[9px] mt-[6px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7]"
                >
                    <Text className="flex-1 text-[12px] text-[#09090B]">
                        {depth > 0 ? '↳ ' : '☑️ '}{st.title}
                    </Text>
                    <View className="flex-row items-center gap-[8px]">
                        <TouchableOpacity
                            onPress={() => {
                                if (isAddingHere) {
                                    setActiveDraftPath(null);
                                    setNestedDraftInput('');
                                } else {
                                    setActiveDraftPath(path);
                                    setNestedDraftInput('');
                                }
                            }}
                            className={`px-[6px] py-[2px] rounded-[5px] border ${
                                isAddingHere ? 'bg-[#09090B] border-[#09090B]' : 'bg-[#FFFFFF] border-[#E4E4E7]'
                            }`}
                        >
                            <Text className={`text-[10px] font-bold ${isAddingHere ? 'text-[#FFFFFF]' : 'text-[#09090B]'}`}>
                                + Sub
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleRemoveSubtaskDraft(path)}>
                            <Text style={{ color: '#b91c1c', fontWeight: 'bold' }}>✕</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {isAddingHere && (
                    <View
                        style={{ marginLeft: Math.min(depth + 1, 5) * 14 }}
                        className="flex-row items-center gap-[6px] mt-[6px]"
                    >
                        <TextInput
                            className="flex-1 bg-[#FFFFFF] border border-[#09090B] rounded-[8px] px-[10px] py-[7px] text-[12px] text-[#09090B]"
                            placeholder={`Sub-item under "${st.title.slice(0, 18)}"...`}
                            placeholderTextColor="#a1a1aa"
                            value={nestedDraftInput}
                            onChangeText={setNestedDraftInput}
                            autoFocus
                            returnKeyType="done"
                            onSubmitEditing={() => handleAddNestedDraft(path)}
                        />
                        <TouchableOpacity
                            className="px-[10px] py-[7px] bg-[#09090B] rounded-[8px]"
                            onPress={() => handleAddNestedDraft(path)}
                        >
                            <Text className="text-[11px] font-bold text-[#FFFFFF]">Add</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {st.children?.map((child, ci) => renderDraftSubtaskNode(child, [...path, ci]))}
            </View>
        );
    };

    const handleCreateTask = async () => {
        if (!title.trim()) {
            Alert.alert('Missing Title', 'Please enter a title for the task.');
            return;
        }
        if (!dueDate.trim()) {
            Alert.alert('Missing Due Date', 'Please select a due date before assigning team members.');
            return;
        }

        const todayStr = getFormattedDate(0);
        if (dueDate.trim() < todayStr) {
            Alert.alert(
                'Invalid Due Date',
                `Due date cannot be in the past (${dueDate.trim()}). Please choose today (${todayStr}) or a future date.`
            );
            return;
        }
        if (selectedAssignees.length === 0) {
            Alert.alert('No Assignees', 'Please select at least 1 assignee who is free on the due date.');
            return;
        }
        if (selectedAssignees.length > 10) {
            Alert.alert('Too Many Assignees', 'A task can have a maximum of 10 assignees.');
            return;
        }
        if (selectedWatchers.length > 10) {
            Alert.alert('Too Many Watchers', 'A task can have a maximum of 10 watchers.');
            return;
        }

        try {
            setCreatingTask(true);
            const defaultAssignee = selectedAssignees[0]?.id || currentUser?.id;
            const serializeDraftSubtasks = (list: DraftSubtask[]): any[] =>
                list.map((s) => ({
                    title: s.title,
                    assigneeId: s.assigneeId || defaultAssignee,
                    children: s.children?.length ? serializeDraftSubtasks(s.children) : undefined,
                }));

            const payload: any = {
                title: title.trim(),
                description: description.trim() || undefined,
                priority,
                dueDate: dueDate.trim(),
                assigneeIds: selectedAssignees.map((a) => a.id),
                watcherIds: selectedWatchers.map((w) => w.id),
                estimatedHours: estimatedHours ? parseFloat(estimatedHours) : undefined,
                subtasks: serializeDraftSubtasks(newSubtasks),
            };
            if (taskProjectId) {
                payload.projectId = taskProjectId;
            }

            const res = await apiClient.post('/tasks', payload);

            if (res.data?.warning) {
                Alert.alert('Notice', res.data.warning, [{ text: 'OK', onPress: () => navigation.goBack() }]);
            } else {
                Alert.alert(
                    'Task Created',
                    `Task ${res.data?.task?.taskCode || ''} created with ${selectedAssignees.length} assignee(s) & ${selectedWatchers.length} watcher(s).`,
                    [{ text: 'OK', onPress: () => navigation.goBack() }]
                );
            }
        } catch (err: any) {
            Alert.alert('Creation Failed', err.response?.data?.message || 'Failed to create task.');
        } finally {
            setCreatingTask(false);
        }
    };

    const filteredAssignees = useMemo(() => {
        if (!assigneeSearchQuery.trim()) return assigneeList;
        const q = assigneeSearchQuery.toLowerCase();
        return assigneeList.filter(
            (u) =>
                u.fullName.toLowerCase().includes(q) ||
                (u.department && u.department.toLowerCase().includes(q)) ||
                (u.designation && u.designation.toLowerCase().includes(q))
        );
    }, [assigneeList, assigneeSearchQuery]);

    const filteredWatchers = useMemo(() => {
        const pool = watcherList.length > 0 ? watcherList : assigneeList;
        if (!watcherSearchQuery.trim()) return pool;
        const q = watcherSearchQuery.toLowerCase();
        return pool.filter(
            (u) =>
                u.fullName.toLowerCase().includes(q) ||
                (u.department && u.department.toLowerCase().includes(q)) ||
                (u.designation && u.designation.toLowerCase().includes(q))
        );
    }, [watcherList, assigneeList, watcherSearchQuery]);

    const filteredProjects = useMemo(() => {
        if (!projectSearchQuery.trim()) return projects;
        const q = projectSearchQuery.toLowerCase();
        return projects.filter((p) => p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q));
    }, [projects, projectSearchQuery]);

    const selectedProject = useMemo(() => projects.find((p) => p.id === taskProjectId), [projects, taskProjectId]);

    return (
        <SafeAreaView className="flex-1 bg-[#FFFFFF]">
            {/* Header Bar */}
            <View className="flex-row items-center justify-between px-[16px] py-[12px] bg-[#FFFFFF] border-b border-[#E4E4E7]">
                <View className="flex-row items-center gap-[10px]">
                    <TouchableOpacity className="px-[8px] py-[4px]" onPress={() => navigation.goBack()} activeOpacity={0.7}>
                        <Text className="text-[16px] font-bold text-[#09090B]">‹ Back</Text>
                    </TouchableOpacity>
                    <View>
                        <Text className="text-[18px] font-extrabold text-[#09090B]">Create New Task</Text>
                        <Text className="text-[12px] text-[#71717A]">Assign team members and track delivery</Text>
                    </View>
                </View>
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                className="flex-1"
            >
                <ScrollView
                    className="flex-1"
                    contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* 1. Title */}
                    <Text className="mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">TASK TITLE *</Text>
                    <TextInput
                        className="px-[12px] py-[10px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7] text-[13px] text-[#09090B]"
                        placeholder="e.g. Implement OAuth SSO authentication"
                        placeholderTextColor="#a1a1aa"
                        value={title}
                        onChangeText={setTitle}
                    />

                    {/* 2. Description */}
                    <Text className="mt-[14px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">DESCRIPTION (OPTIONAL)</Text>
                    <TextInput
                        className="px-[12px] py-[10px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7] text-[13px] text-[#09090B]"
                        style={{ minHeight: 72, textAlignVertical: 'top' }}
                        placeholder="Task scope and deliverables..."
                        placeholderTextColor="#a1a1aa"
                        value={description}
                        onChangeText={setDescription}
                        multiline
                    />

                    {/* 3. Project Dropdown */}
                    <Text className="mt-[14px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">PROJECT</Text>
                    <View className="mb-[4px]">
                        <TouchableOpacity
                            className={`flex-row items-center justify-between p-[12px] bg-[#f9fafb] rounded-[10px] border ${
                                projectDropdownOpen ? 'border-[#09090b]' : 'border-[#e4e4e7]'
                            }`}
                            onPress={() => {
                                if (!projectDropdownOpen) fetchProjects();
                                setProjectDropdownOpen(!projectDropdownOpen);
                            }}
                            activeOpacity={0.8}
                        >
                            <View style={{ flex: 1, marginRight: 8 }}>
                                <Text className="text-[12.5px] font-semibold text-[#09090B]">
                                    {selectedProject ? `[${selectedProject.code}] ${selectedProject.name}` : 'Standalone (No Project)'}
                                </Text>
                                <Text className="mt-[2px] text-[10.5px] text-[#71717A]">
                                    {selectedProject
                                        ? 'Project-scoped task • Assignees filtered to project team'
                                        : 'Independent task • Available across organization'}
                                </Text>
                            </View>
                            <Text className="text-[11px] font-bold text-[#52525B]">
                                {projectDropdownOpen ? '▲' : '▼'}
                            </Text>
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
                                <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                                    <TouchableOpacity
                                        className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${
                                            taskProjectId === '' ? 'bg-[#f4f4f5]' : ''
                                        }`}
                                        onPress={() => {
                                            setTaskProjectId('');
                                            setSelectedAssignees([]);
                                            fetchAssigneeAvailability(dueDate, '');
                                            setProjectDropdownOpen(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <View className="flex-1 flex-row items-center gap-[8px]">
                                            <View className="px-[6px] py-[2px] bg-[#f4f4f5] rounded-[4px] border border-[#e4e4e7]">
                                                <Text className="text-[9.5px] font-extrabold text-[#52525b]">STANDALONE</Text>
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text className="text-[12px] font-bold text-[#09090B]">Standalone</Text>
                                                <Text className="mt-[1px] text-[10px] text-[#71717A]">No project association</Text>
                                            </View>
                                        </View>
                                    </TouchableOpacity>

                                    {filteredProjects.map((p) => {
                                        const isSelected = taskProjectId === p.id;
                                        return (
                                            <TouchableOpacity
                                                key={p.id}
                                                className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${
                                                    isSelected ? 'bg-[#f4f4f5]' : ''
                                                }`}
                                                onPress={() => {
                                                    setTaskProjectId(p.id);
                                                    setSelectedAssignees([]);
                                                    fetchAssigneeAvailability(dueDate, p.id);
                                                    setProjectDropdownOpen(false);
                                                }}
                                                activeOpacity={0.7}
                                            >
                                                <View className="flex-1 flex-row items-center gap-[8px]">
                                                    <View className="px-[7px] py-[2.5px] bg-[#09090b] rounded-[5px]">
                                                        <Text className="text-[10px] font-extrabold text-[#ffffff]">{p.code}</Text>
                                                    </View>
                                                    <View style={{ flex: 1 }}>
                                                        <Text className="text-[12px] font-bold text-[#09090B]" numberOfLines={1}>
                                                            {p.name}
                                                        </Text>
                                                        <Text className="mt-[1px] text-[10px] text-[#71717A]">Code: {p.code}</Text>
                                                    </View>
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        )}
                    </View>

                    {/* 4. Priority */}
                    <Text className="mt-[12px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">PRIORITY</Text>
                    <View className="flex-row flex-wrap mb-[4px] gap-[8px]">
                        {['Low', 'Medium', 'High', 'Critical'].map((p) => {
                            const isSelected = priority === p;
                            return (
                                <TouchableOpacity
                                    key={p}
                                    className={`px-[12px] py-[7px] rounded-[8px] border ${
                                        isSelected ? 'bg-[#09090B] border-[#09090B]' : 'bg-[#F4F4F5] border-[#E4E4E7]'
                                    }`}
                                    onPress={() => setPriority(p)}
                                >
                                    <Text className={`text-[12px] ${isSelected ? 'font-bold text-[#ffffff]' : 'font-semibold text-[#52525B]'}`}>
                                        {p}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* 5. STEP 1: DUE DATE */}
                    <View className="p-[12px] mt-[14px] bg-[#F9FAFB] rounded-[12px] border border-[#E4E4E7]">
                        <View className="flex-row items-center mb-[4px] gap-[6px]">
                            <Text className="px-[6px] py-[2px] bg-[#09090B] rounded-[4px] text-[10px] font-extrabold text-[#ffffff]">STEP 1</Text>
                            <Text className="text-[12px] font-extrabold text-[#09090B] tracking-[0.5px]">SELECT TARGET DUE DATE *</Text>
                        </View>
                        <Text className="mb-[8px] text-[11px] text-[#71717A]">
                            Assignee availability is evaluated against this due date to ensure assignees are free.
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
                                        className={`px-[10px] py-[5px] rounded-[6px] border ${
                                            isSelected ? 'bg-[#09090B] border-[#09090B]' : 'bg-[#F4F4F5] border-[#E4E4E7]'
                                        }`}
                                        onPress={() => setDueDate(calculated)}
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
                            onChange={(dt) => setDueDate(dt)}
                            minDate={getFormattedDate(0)}
                            placeholder="Select task due date"
                            required={true}
                        />

                        {dueDate.length === 10 && dueDate < getFormattedDate(0) && (
                            <Text className="mt-[4px] text-[11px] font-bold text-[#dc2626]">
                                Due date cannot be in the past ({dueDate}). Please choose today or a future date.
                            </Text>
                        )}

                        {loadingAvailability && (
                            <View className="flex-row items-center mt-[6px] gap-[6px]">
                                <ActivityIndicator size="small" color="#09090b" />
                                <Text className="text-[11px] text-[#71717A]">Checking team availability for {dueDate}...</Text>
                            </View>
                        )}
                    </View>

                    {/* 6. STEP 2: ASSIGNEES */}
                    <View className="p-[12px] mt-[12px] bg-[#F9FAFB] rounded-[12px] border border-[#E4E4E7]">
                        <View className="flex-row items-center mb-[4px] gap-[6px]">
                            <Text className="px-[6px] py-[2px] bg-[#09090B] rounded-[4px] text-[10px] font-extrabold text-[#ffffff]">STEP 2</Text>
                            <Text className="text-[12px] font-extrabold text-[#09090B] tracking-[0.5px]">
                                ASSIGNEES ({selectedAssignees.length}/10 SELECTED) *
                            </Text>
                        </View>

                        {!dueDate ? (
                            <View className="p-[8px] mt-[4px] bg-[#fef2f2] rounded-[8px] border border-[#fca5a5]">
                                <Text className="text-[11px] font-semibold text-[#991b1b]">
                                    Please select a Due Date above first to check assignee availability.
                                </Text>
                            </View>
                        ) : (
                            <>
                                <TouchableOpacity
                                    className="flex-row items-center justify-between px-[12px] py-[10px] mt-[4px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]"
                                    onPress={() => setAssigneeDropdownOpen(!assigneeDropdownOpen)}
                                    activeOpacity={0.8}
                                >
                                    <Text className="text-[12px] font-semibold text-[#09090B]">
                                        {selectedAssignees.length > 0
                                            ? `${selectedAssignees.length} Assignee(s) Selected (Max 10)`
                                            : 'Choose Assignees (Must be Free on Due Date)'}
                                    </Text>
                                    <Text className="text-[11px] font-bold text-[#52525B]">
                                        {assigneeDropdownOpen ? '▲ Close' : '▼ Select'}
                                    </Text>
                                </TouchableOpacity>

                                {assigneeDropdownOpen && (
                                    <View className="p-[6px] mt-[6px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]">
                                        <TextInput
                                            className="px-[10px] py-[6px] mb-[6px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] text-[12px] text-[#09090B]"
                                            placeholder="Search team member..."
                                            placeholderTextColor="#a1a1aa"
                                            value={assigneeSearchQuery}
                                            onChangeText={setAssigneeSearchQuery}
                                        />
                                        <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                                            {filteredAssignees.length === 0 ? (
                                                <View style={{ padding: 14, alignItems: 'center' }}>
                                                    <Text style={{ fontSize: 12, color: '#94a3b8' }}>
                                                        {taskProjectId ? 'No team members assigned to this project yet.' : 'No team members found.'}
                                                    </Text>
                                                </View>
                                            ) : (
                                                filteredAssignees.map((u) => {
                                                    const isSelected = selectedAssignees.some((a) => a.id === u.id);
                                                    const isFree = u.isFree !== false;
                                                    return (
                                                        <TouchableOpacity
                                                            key={u.id}
                                                            className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${
                                                                !isFree ? 'opacity-40' : ''
                                                            } ${isSelected ? 'bg-[#f4f4f5]' : ''}`}
                                                            onPress={() => handleToggleAssignee(u)}
                                                            activeOpacity={0.7}
                                                        >
                                                            <View className="flex-1 flex-row items-center gap-[8px]">
                                                                <View
                                                                    className={`w-[8px] h-[8px] rounded-[4px] ${
                                                                        isFree ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
                                                                    }`}
                                                                />
                                                                <View className="flex-1">
                                                                    <Text className="text-[12px] font-bold text-[#09090B]">{u.fullName}</Text>
                                                                    <Text className="mt-[1px] text-[10px] text-[#71717A]">
                                                                        {u.designation || u.department || 'Team Member'}
                                                                        {isFree
                                                                            ? ' • 🟢 Free'
                                                                            : ` • 🔴 On Leave (${u.leaveInfo?.type || 'Leave'})`}
                                                                    </Text>
                                                                </View>
                                                            </View>
                                                            <Text className="text-[14px]">{isSelected ? '☑️' : isFree ? '⬜' : '🚫'}</Text>
                                                        </TouchableOpacity>
                                                    );
                                                })
                                            )}
                                        </ScrollView>
                                    </View>
                                )}

                                {selectedAssignees.length > 0 && (
                                    <View className="flex-row flex-wrap mt-[8px] gap-[6px]">
                                        {selectedAssignees.map((a) => (
                                            <View
                                                key={a.id}
                                                className="flex-row items-center px-[10px] py-[4px] gap-[6px] bg-[#FFFFFF] rounded-[16px] border border-[#E4E4E7]"
                                            >
                                                <Text className="text-[11px] font-semibold text-[#09090B]">👤 {a.fullName}</Text>
                                                <TouchableOpacity onPress={() => handleToggleAssignee(a)}>
                                                    <Text className="ml-[2px] text-[11px] font-extrabold text-[#b91c1c]">✕</Text>
                                                </TouchableOpacity>
                                            </View>
                                        ))}
                                    </View>
                                )}
                            </>
                        )}
                    </View>

                    {/* 7. WATCHERS */}
                    <View className="p-[12px] mt-[12px] bg-[#F9FAFB] rounded-[12px] border border-[#E4E4E7]">
                        <View className="flex-row items-center mb-[4px] gap-[6px]">
                            <Text className="px-[6px] py-[2px] bg-[#3f3f46] rounded-[4px] text-[10px] font-extrabold text-[#ffffff]">WATCHERS</Text>
                            <Text className="text-[12px] font-extrabold text-[#09090B] tracking-[0.5px]">
                                WATCHERS ({selectedWatchers.length}/10 SELECTED)
                            </Text>
                        </View>

                        <TouchableOpacity
                            className="flex-row items-center justify-between px-[12px] py-[10px] mt-[4px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]"
                            onPress={() => setWatcherDropdownOpen(!watcherDropdownOpen)}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[12px] font-semibold text-[#09090B]">
                                👁️{' '}
                                {selectedWatchers.length > 0
                                    ? `${selectedWatchers.length} Watcher(s) Selected (Max 10)`
                                    : 'Add Watchers (Optional, Max 10)'}
                            </Text>
                            <Text className="text-[11px] font-bold text-[#52525B]">{watcherDropdownOpen ? '▲ Close' : '▼ Select'}</Text>
                        </TouchableOpacity>

                        {watcherDropdownOpen && (
                            <View className="p-[6px] mt-[6px] bg-[#FFFFFF] rounded-[10px] border border-[#E4E4E7]">
                                <TextInput
                                    className="px-[10px] py-[6px] mb-[6px] bg-[#F9FAFB] rounded-[8px] border border-[#E4E4E7] text-[12px] text-[#09090B]"
                                    placeholder="Search watchers..."
                                    placeholderTextColor="#a1a1aa"
                                    value={watcherSearchQuery}
                                    onChangeText={setWatcherSearchQuery}
                                />
                                <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                                    {filteredWatchers.map((u) => {
                                        const isSelected = selectedWatchers.some((w) => w.id === u.id);
                                        return (
                                            <TouchableOpacity
                                                key={u.id}
                                                className={`flex-row items-center justify-between p-[10px] rounded-[8px] ${
                                                    isSelected ? 'bg-[#f4f4f5]' : ''
                                                }`}
                                                onPress={() => handleToggleWatcher(u)}
                                                activeOpacity={0.7}
                                            >
                                                <View className="flex-1 flex-row items-center gap-[8px]">
                                                    <Text style={{ fontSize: 13 }}>👁️</Text>
                                                    <View>
                                                        <Text className="text-[12px] font-bold text-[#09090B]">{u.fullName}</Text>
                                                        <Text className="mt-[1px] text-[10px] text-[#71717A]">
                                                            {u.designation || u.department || 'Team Member'}
                                                        </Text>
                                                    </View>
                                                </View>
                                                <Text className="text-[14px]">{isSelected ? '☑️' : '⬜'}</Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        )}

                        {selectedWatchers.length > 0 && (
                            <View className="flex-row flex-wrap mt-[8px] gap-[6px]">
                                {selectedWatchers.map((w) => (
                                    <View
                                        key={w.id}
                                        className="flex-row items-center px-[10px] py-[4px] gap-[6px] bg-[#FFFFFF] rounded-[16px] border border-[#E4E4E7]"
                                    >
                                        <Text className="text-[11px] font-semibold text-[#09090B]">👁️ {w.fullName}</Text>
                                        <TouchableOpacity onPress={() => handleToggleWatcher(w)}>
                                            <Text className="ml-[2px] text-[11px] font-extrabold text-[#b91c1c]">✕</Text>
                                        </TouchableOpacity>
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>

                    {/* 8. Estimated Hours */}
                    <Text className="mt-[14px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">ESTIMATED HOURS</Text>
                    <TextInput
                        className="px-[12px] py-[10px] bg-[#F9FAFB] rounded-[10px] border border-[#E4E4E7] text-[13px] text-[#09090B]"
                        value={estimatedHours}
                        onChangeText={setEstimatedHours}
                        keyboardType="numeric"
                        placeholder="8"
                        placeholderTextColor="#a1a1aa"
                    />

                    {/* 9. Inline Checklist Items (Nested Subtasks) */}
                    <Text className="mt-[14px] mb-[6px] text-[11px] font-bold text-[#52525B] tracking-[0.5px]">
                        CHECKLIST ITEMS ({countDraftSubtasks(newSubtasks)})
                    </Text>
                    <View className="flex-row gap-[8px]">
                        <TextInput
                            className="flex-1 bg-[#F9FAFB] border border-[#E4E4E7] rounded-[10px] px-[12px] py-[9px] text-[13px] text-[#09090B]"
                            placeholder="Add subtask item..."
                            placeholderTextColor="#a1a1aa"
                            value={subtaskInput}
                            onChangeText={setSubtaskInput}
                            returnKeyType="done"
                            onSubmitEditing={handleAddSubtaskDraft}
                        />
                        <TouchableOpacity
                            className="items-center justify-center px-[14px] bg-[#09090B] rounded-[10px]"
                            onPress={handleAddSubtaskDraft}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[12px] font-bold text-[#FFFFFF]">+ Add</Text>
                        </TouchableOpacity>
                    </View>

                    {newSubtasks.map((st, idx) => renderDraftSubtaskNode(st, [idx]))}
                </ScrollView>

                {/* Bottom Action Footer */}
                <View className="flex-row gap-[10px] px-[16px] py-[12px] bg-[#FFFFFF] border-t border-[#E4E4E7]">
                    <TouchableOpacity
                        className="px-[18px] py-[12px] bg-[#F4F4F5] rounded-[10px] border border-[#E4E4E7] items-center justify-center"
                        onPress={() => navigation.goBack()}
                        disabled={creatingTask}
                    >
                        <Text className="text-[13px] font-semibold text-[#09090B]">Cancel</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="flex-1 items-center justify-center py-[12px] bg-[#09090B] rounded-[10px]"
                        onPress={handleCreateTask}
                        disabled={creatingTask}
                        activeOpacity={0.85}
                    >
                        {creatingTask ? (
                            <ActivityIndicator color="#ffffff" size="small" />
                        ) : (
                            <Text className="text-[14px] font-bold text-[#FFFFFF]">Create Task</Text>
                        )}
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}
