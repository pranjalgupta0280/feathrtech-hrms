// frontend/src/components/CreateProjectModal.tsx
import React, { useState, useEffect, useMemo } from 'react';
import {
    StyleSheet,
    Text,
    View,
    Modal,
    TextInput,
    TouchableOpacity,
    ScrollView,
    ActivityIndicator,
    Alert,
    Platform,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../api/client';

interface CreateProjectModalProps {
    visible: boolean;
    onClose: () => void;
    onProjectCreated: (newProject: any) => void;
    initialData?: any; // If editing
    currentUser?: UserItem | any;
}

interface UserItem {
    id: string;
    fullName: string;
    department?: string;
    role?: string;
    designation?: string;
}

export default function CreateProjectModal({
    visible,
    onClose,
    onProjectCreated,
    initialData,
    currentUser,
}: CreateProjectModalProps) {
    const isEditing = !!initialData;

    const [name, setName] = useState(initialData?.name || '');
    const [template, setTemplate] = useState(initialData?.template || 'Standard Agile Delivery');
    const [type, setType] = useState<'Client' | 'Internal' | 'Support'>(initialData?.type || 'Client');
    const [clientName, setClientName] = useState(initialData?.clientName || '');
    const [department, setDepartment] = useState(initialData?.department || 'Engineering');
    const [startDate, setStartDate] = useState(initialData?.startDate || '2026-09-01');
    const [targetEndDate, setTargetEndDate] = useState(initialData?.targetEndDate || '2026-12-15');
    const [priority, setPriority] = useState<'Critical' | 'High' | 'Medium' | 'Low'>(initialData?.priority || 'High');
    const [budgetHours, setBudgetHours] = useState(initialData?.budgetHours ? String(initialData.budgetHours) : '500');
    const [visibility, setVisibility] = useState<'Members only' | 'Everyone'>(initialData?.visibility || 'Members only');
    const [description, setDescription] = useState(initialData?.description || '');

    // Team Members Selection State
    const [availableUsers, setAvailableUsers] = useState<UserItem[]>([]);
    const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>(
        initialData?.members ? initialData.members.map((m: any) => m.userId || m.id) : []
    );
    const [memberSearchQuery, setMemberSearchQuery] = useState('');

    const [submitting, setSubmitting] = useState(false);
    const [fallbackUser, setFallbackUser] = useState<any>(null);

    useEffect(() => {
        if (!currentUser) {
            AsyncStorage.getItem('user').then((raw) => {
                if (raw) {
                    try {
                        setFallbackUser(JSON.parse(raw));
                    } catch {
                        // ignore
                    }
                }
            });
        }
    }, [currentUser]);

    const effectiveUser = currentUser || fallbackUser;

    // Synchronize all saved project details whenever modal becomes visible or initialData changes
    useEffect(() => {
        if (!visible) return;

        if (initialData) {
            setName(initialData.name || '');
            setTemplate(initialData.template || 'Standard Agile Delivery');
            setType(initialData.type || 'Client');
            setClientName(initialData.clientName || '');
            setDepartment(initialData.department || 'Engineering');
            setStartDate(initialData.startDate ? String(initialData.startDate).slice(0, 10) : '2026-09-01');
            setTargetEndDate(initialData.targetEndDate ? String(initialData.targetEndDate).slice(0, 10) : '2026-12-15');
            setPriority(initialData.priority || 'High');
            setBudgetHours(initialData.budgetHours != null ? String(initialData.budgetHours) : '500');
            setVisibility(initialData.visibility || 'Members only');
            setDescription(initialData.description || '');

            let initialMembers: string[] = [];
            if (Array.isArray(initialData.memberIds)) {
                initialMembers = initialData.memberIds;
            } else if (Array.isArray(initialData.members)) {
                initialMembers = initialData.members.map((m: any) => m.userId || m.id).filter(Boolean);
            }
            setSelectedMemberIds(initialMembers);

            // Fetch fresh members from server for existing project
            if (initialData.id) {
                apiClient.get(`/projects/${initialData.id}/members`)
                    .then((res) => {
                        if (Array.isArray(res.data) && res.data.length > 0) {
                            const ids = res.data.map((m: any) => m.userId || m.id).filter(Boolean);
                            setSelectedMemberIds(ids);
                        }
                    })
                    .catch(() => { });
            }
        } else {
            // Fresh create project mode
            setName('');
            setTemplate('Standard Agile Delivery');
            setType('Client');
            setClientName('');
            setDepartment('Engineering');
            setStartDate('2026-09-01');
            setTargetEndDate('2026-12-15');
            setPriority('High');
            setBudgetHours('500');
            setVisibility('Members only');
            setDescription('');
            setSelectedMemberIds([]);
            setMemberSearchQuery('');
        }
    }, [visible, initialData]);

    // Fetch available users on mount / modal open
    useEffect(() => {
        let isMounted = true;
        if (visible) {
            apiClient.get('/tasks/assignees')
                .then((res) => {
                    if (isMounted && Array.isArray(res.data)) {
                        setAvailableUsers(res.data);
                    }
                })
                .catch(() => { });
        }
        return () => {
            isMounted = false;
        };
    }, [visible]);

    const filteredUsers = useMemo(() => {
        if (!memberSearchQuery.trim()) return availableUsers;
        const q = memberSearchQuery.toLowerCase();
        return availableUsers.filter((u) =>
            (u.fullName && u.fullName.toLowerCase().includes(q)) ||
            (u.department && u.department.toLowerCase().includes(q)) ||
            (u.role && u.role.toLowerCase().includes(q)) ||
            (u.designation && u.designation.toLowerCase().includes(q))
        );
    }, [availableUsers, memberSearchQuery]);

    const handleToggleMember = (userId: string) => {
        setSelectedMemberIds((prev) =>
            prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
        );
    };

    const handleRemoveMember = (userId: string) => {
        setSelectedMemberIds((prev) => prev.filter((id) => id !== userId));
    };

    const handleSubmit = async () => {
        if (!name.trim()) {
            Alert.alert('Required Field', 'Please enter a project name.');
            return;
        }

        if (type === 'Client' && !clientName.trim()) {
            Alert.alert('Client Name Required', 'Please enter a client name for Client projects.');
            return;
        }

        if (targetEndDate < startDate) {
            Alert.alert('Invalid Dates', 'Target end date must be on or after the start date.');
            return;
        }

        try {
            setSubmitting(true);
            const payload: any = {
                name: name.trim(),
                template,
                type,
                clientName: type === 'Client' ? clientName.trim() : undefined,
                pmId: isEditing ? (initialData?.pmId || effectiveUser?.id) : (effectiveUser?.id || initialData?.pmId),
                memberIds: selectedMemberIds,
                department,
                startDate,
                targetEndDate,
                priority,
                budgetHours: budgetHours ? parseFloat(budgetHours) : undefined,
                visibility,
                description: description.trim() || undefined,
            };

            let res;
            if (isEditing && initialData?.id) {
                res = await apiClient.patch(`/projects/${initialData.id}`, payload);
            } else {
                res = await apiClient.post('/projects', payload);
            }

            Alert.alert('Success', `Project '${name}' ${isEditing ? 'updated' : 'created'} successfully.`);
            onProjectCreated(res.data);
            onClose();
        } catch (err: any) {
            const msg = err.response?.data?.message || err.message || 'Failed to save project';
            Alert.alert('Error', Array.isArray(msg) ? msg.join(', ') : msg);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    {/* Header */}
                    <View style={styles.header}>
                        <View>
                            <Text style={styles.headerTitle}>{isEditing ? 'Edit Project' : 'Create Project'}</Text>
                            <Text style={styles.headerSub}>Table 11 · Project Management Form</Text>
                        </View>
                        <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M18 6L6 18M6 6l12 12" />
                            </Svg>
                        </TouchableOpacity>
                    </View>

                    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
                        {/* 1. Name */}
                        <Text style={styles.label}>PROJECT NAME *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. Client Portal Revamp"
                            placeholderTextColor="#94a3b8"
                            value={name}
                            onChangeText={setName}
                        />

                        {/* 2. Type */}
                        <Text style={styles.label}>TYPE *</Text>
                        <View style={styles.chipsRow}>
                            {(['Client', 'Internal', 'Support'] as const).map((t) => (
                                <TouchableOpacity
                                    key={t}
                                    style={[styles.chip, type === t && styles.chipActive]}
                                    onPress={() => setType(t)}
                                >
                                    <Text style={[styles.chipText, type === t && styles.chipTextActive]}>{t}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* 3. Client Name (if Client) */}
                        {type === 'Client' && (
                            <View style={{ marginTop: 12 }}>
                                <Text style={styles.label}>CLIENT NAME *</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="e.g. Acme Enterprise Solutions"
                                    placeholderTextColor="#94a3b8"
                                    value={clientName}
                                    onChangeText={setClientName}
                                />
                            </View>
                        )}

                        {/* 4. Template */}
                        <Text style={styles.label}>TEMPLATE</Text>
                        <View style={styles.chipsRow}>
                            {['Standard Agile Delivery', 'Client Fixed-Price', 'Internal Core'].map((tmp) => (
                                <TouchableOpacity
                                    key={tmp}
                                    style={[styles.chip, template === tmp && styles.chipActive]}
                                    onPress={() => setTemplate(tmp)}
                                >
                                    <Text style={[styles.chipText, template === tmp && styles.chipTextActive]}>
                                        {tmp.split(' ')[0]}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* 5. Department & Priority */}
                        <View style={styles.row2}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.label}>DEPARTMENT *</Text>
                                <TextInput
                                    style={styles.input}
                                    value={department}
                                    onChangeText={setDepartment}
                                    placeholder="e.g. Engineering"
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.label}>PRIORITY *</Text>
                                <View style={styles.chipsRow}>
                                        {(['Critical', 'High', 'Medium', 'Low'] as const).map((p) => (
                                            <TouchableOpacity
                                                key={p}
                                                style={[styles.chip, priority === p && styles.chipActive, { flex: 1, paddingHorizontal: 4 }]}
                                                onPress={() => setPriority(p)}
                                            >
                                                <Text style={[styles.chipText, priority === p && styles.chipTextActive]} numberOfLines={1}>{p}</Text>
                                            </TouchableOpacity>
                                        ))}
                                </View>
                            </View>
                        </View>

                        {/* 6. Dates (Start & Target End) */}
                        <View style={styles.row2}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.label}>START DATE *</Text>
                                <TextInput
                                    style={styles.input}
                                    value={startDate}
                                    onChangeText={setStartDate}
                                    placeholder="YYYY-MM-DD"
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.label}>TARGET END DATE *</Text>
                                <TextInput
                                    style={styles.input}
                                    value={targetEndDate}
                                    onChangeText={setTargetEndDate}
                                    placeholder="YYYY-MM-DD"
                                />
                            </View>
                        </View>

                        {/* 7. Budget Hours & Visibility */}
                        <View style={styles.row2}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.label}>BUDGET HOURS</Text>
                                <TextInput
                                    style={styles.input}
                                    value={budgetHours}
                                    onChangeText={setBudgetHours}
                                    keyboardType="numeric"
                                    placeholder="e.g. 500"
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.label}>VISIBILITY *</Text>
                                <View style={styles.chipsRow}>
                                    {(['Members only', 'Everyone'] as const).map((v) => (
                                        <TouchableOpacity
                                            key={v}
                                            style={[styles.chip, visibility === v && styles.chipActive, { flex: 1 }]}
                                            onPress={() => setVisibility(v)}
                                        >
                                            <Text style={[styles.chipText, visibility === v && styles.chipTextActive]}>
                                                {v.split(' ')[0]}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>
                        </View>

                        {/* 8. Project Manager (current user) */}
                        <Text style={styles.label}>PROJECT MANAGER *</Text>
                        <View style={styles.dropdownTrigger}>
                            <Text style={styles.dropdownTriggerText} numberOfLines={1}>
                                👔 {initialData?.pmName || effectiveUser?.fullName || 'Project Manager'}
                            </Text>
                        </View>

                        {/* 9. Team Members Selection (Multi-select) */}
                        <View style={styles.membersSectionHeader}>
                            <Text style={styles.label}>TEAM MEMBERS ({selectedMemberIds.length} SELECTED)</Text>
                            {selectedMemberIds.length > 0 && (
                                <TouchableOpacity onPress={() => setSelectedMemberIds([])}>
                                    <Text style={styles.clearAllText}>Clear All</Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        {/* Search filter for members */}
                        <TextInput
                            style={styles.memberSearchInput}
                            placeholder="Filter colleagues to add..."
                            placeholderTextColor="#94a3b8"
                            value={memberSearchQuery}
                            onChangeText={setMemberSearchQuery}
                        />

                        {/* Available Members toggle list */}
                        <View style={styles.membersListCard}>
                            <ScrollView style={{ maxHeight: 160 }} nestedScrollEnabled showsVerticalScrollIndicator={true}>
                                {filteredUsers.map((u) => {
                                    const isSelected = selectedMemberIds.includes(u.id);
                                    return (
                                        <TouchableOpacity
                                            key={u.id}
                                            style={[styles.memberItemRow, isSelected && styles.memberItemRowActive]}
                                            onPress={() => handleToggleMember(u.id)}
                                            activeOpacity={0.7}
                                        >
                                            <View style={styles.memberItemLeft}>
                                                <View style={[styles.checkboxBox, isSelected && styles.checkboxBoxActive]}>
                                                    {isSelected && <Text style={styles.checkboxCheck}>✓</Text>}
                                                </View>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={[styles.memberItemName, isSelected && styles.memberItemNameActive]}>
                                                        {u.fullName}
                                                    </Text>
                                                    <Text style={styles.memberItemSub} numberOfLines={1}>
                                                        {u.department || 'General'} {u.role ? `· ${u.role}` : ''}
                                                    </Text>
                                                </View>
                                            </View>
                                        </TouchableOpacity>
                                    );
                                })}
                                {filteredUsers.length === 0 && (
                                    <Text style={styles.noMembersFoundText}>No colleagues match search.</Text>
                                )}
                            </ScrollView>
                        </View>

                        {/* 10. Description */}
                        <Text style={styles.label}>DESCRIPTION / CHARTER</Text>
                        <TextInput
                            style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                            placeholder="Objectives and scope..."
                            placeholderTextColor="#94a3b8"
                            multiline
                            value={description}
                            onChangeText={setDescription}
                        />

                        {/* Submit Button */}
                        <TouchableOpacity
                            style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
                            onPress={handleSubmit}
                            disabled={submitting}
                            activeOpacity={0.8}
                        >
                            {submitting ? (
                                <ActivityIndicator color="#ffffff" />
                            ) : (
                                <Text style={styles.submitBtnText}>{isEditing ? 'Save Changes' : 'Create Project'}</Text>
                            )}
                        </TouchableOpacity>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    card: {
        backgroundColor: '#ffffff',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingHorizontal: 20,
        paddingTop: 18,
        paddingBottom: Platform.OS === 'ios' ? 40 : 20,
        maxHeight: '90%',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#09090b',
    },
    headerSub: {
        fontSize: 11,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 1,
    },
    closeBtn: {
        padding: 4,
    },
    scroll: {
        paddingTop: 12,
        paddingBottom: 20,
    },
    label: {
        fontSize: 11,
        fontWeight: '700',
        color: '#64748b',
        letterSpacing: 0.5,
        marginBottom: 6,
        marginTop: 10,
    },
    input: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 13,
        fontWeight: '600',
        color: '#0f172a',
    },
    row2: {
        flexDirection: 'row',
        gap: 10,
    },
    chipsRow: {
        flexDirection: 'row',
        gap: 8,
    },
    chip: {
        paddingVertical: 7,
        paddingHorizontal: 14,
        borderRadius: 8,
        backgroundColor: '#f1f5f9',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipActive: {
        backgroundColor: '#09090b',
        borderColor: '#09090b',
    },
    chipText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
    },
    chipTextActive: {
        color: '#ffffff',
    },
    submitBtn: {
        backgroundColor: '#09090b',
        borderRadius: 10,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 20,
    },
    submitBtnText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#ffffff',
    },

    // Dropdown (PM)
    dropdownTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    dropdownTriggerText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#0f172a',
        flex: 1,
    },
    dropdownChevron: {
        fontSize: 12,
        color: '#64748b',
        marginLeft: 8,
    },
    dropdownListContainer: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        marginTop: 4,
        overflow: 'hidden',
    },
    dropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    dropdownItemActive: {
        backgroundColor: '#f1f5f9',
    },
    dropdownItemText: {
        fontSize: 13,
        color: '#334155',
        fontWeight: '500',
        flex: 1,
    },
    dropdownItemTextActive: {
        color: '#09090b',
        fontWeight: '700',
    },
    dropdownItemCheck: {
        fontSize: 13,
        fontWeight: '700',
        color: '#09090b',
        marginLeft: 8,
    },

    // Team Members Multi-Select
    membersSectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 6,
    },
    clearAllText: {
        fontSize: 11,
        fontWeight: '600',
        color: '#ef4444',
    },
    memberSearchInput: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 12,
        color: '#0f172a',
        marginBottom: 8,
    },
    membersListCard: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 10,
        overflow: 'hidden',
    },
    memberItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    memberItemRowActive: {
        backgroundColor: '#f8fafc',
    },
    memberItemLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    checkboxBox: {
        width: 18,
        height: 18,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: '#cbd5e1',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#ffffff',
    },
    checkboxBoxActive: {
        backgroundColor: '#09090b',
        borderColor: '#09090b',
    },
    checkboxCheck: {
        color: '#ffffff',
        fontSize: 11,
        fontWeight: '800',
    },
    memberItemName: {
        fontSize: 13,
        fontWeight: '600',
        color: '#1e293b',
    },
    memberItemNameActive: {
        color: '#09090b',
        fontWeight: '700',
    },
    memberItemSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    noMembersFoundText: {
        fontSize: 12,
        color: '#94a3b8',
        padding: 12,
        textAlign: 'center',
    },
});

