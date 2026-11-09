// frontend/src/components/CreateProjectModal.tsx
import React, { useState } from 'react';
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
import apiClient from '../api/client';

interface CreateProjectModalProps {
    visible: boolean;
    onClose: () => void;
    onProjectCreated: (newProject: any) => void;
    initialData?: any; // If editing
}

export default function CreateProjectModal({
    visible,
    onClose,
    onProjectCreated,
    initialData,
}: CreateProjectModalProps) {
    const isEditing = !!initialData;

    const [name, setName] = useState(initialData?.name || '');
    const [template, setTemplate] = useState(initialData?.template || 'Standard Agile Delivery');
    const [type, setType] = useState<'Client' | 'Internal' | 'Support'>(initialData?.type || 'Client');
    const [clientName, setClientName] = useState(initialData?.clientName || '');
    const [pmId, setPmId] = useState(initialData?.pmId || 'pm-default');
    const [pmName, setPmName] = useState(initialData?.pmName || 'Neha Sharma');
    const [department, setDepartment] = useState(initialData?.department || 'Engineering');
    const [startDate, setStartDate] = useState(initialData?.startDate || '2026-09-01');
    const [targetEndDate, setTargetEndDate] = useState(initialData?.targetEndDate || '2026-12-15');
    const [priority, setPriority] = useState<'Critical' | 'High' | 'Medium' | 'Low'>(initialData?.priority || 'High');
    const [budgetHours, setBudgetHours] = useState(initialData?.budgetHours ? String(initialData.budgetHours) : '500');
    const [visibility, setVisibility] = useState<'Members only' | 'Everyone'>(initialData?.visibility || 'Members only');
    const [description, setDescription] = useState(initialData?.description || '');

    const [submitting, setSubmitting] = useState(false);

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
                pmId: pmId === 'pm-default' ? undefined : pmId,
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
                                    {(['High', 'Critical'] as const).map((p) => (
                                        <TouchableOpacity
                                            key={p}
                                            style={[styles.chip, priority === p && styles.chipActive, { flex: 1 }]}
                                            onPress={() => setPriority(p)}
                                        >
                                            <Text style={[styles.chipText, priority === p && styles.chipTextActive]}>{p}</Text>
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

                        {/* 8. Description */}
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
});

