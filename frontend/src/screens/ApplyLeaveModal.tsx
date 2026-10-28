// frontend/src/screens/ApplyLeaveModal.tsx
import React, { useState } from 'react';
import {
    StyleSheet,
    Modal,
    View,
    Text,
    TextInput,
    ScrollView,
    TouchableOpacity,
    Alert,
} from 'react-native';
import { colors } from '../theme/colors';
import { ActionButton } from '../components/ActionButton';
import { apiFetch } from '../api/client';

interface ApplyLeaveModalProps {
    visible: boolean;
    onClose: () => void;
    onSuccess: () => void;
    leaveTypes: Array<{ id: string; code: string; name: string }>;
}

export const ApplyLeaveModal: React.FC<ApplyLeaveModalProps> = ({
    visible,
    onClose,
    onSuccess,
    leaveTypes,
}) => {
    const [selectedTypeId, setSelectedTypeId] = useState<string>(leaveTypes[0]?.id || '');
    const [startDate, setStartDate] = useState('2026-11-01');
    const [endDate, setEndDate] = useState('2026-11-02');
    const [totalDays, setTotalDays] = useState('2');
    const [sessionType, setSessionType] = useState('Full Day');
    const [reason, setReason] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async () => {
        if (!selectedTypeId) {
            Alert.alert('Error', 'Please select a leave type');
            return;
        }
        if (!reason.trim()) {
            Alert.alert('Error', 'Please enter a reason');
            return;
        }

        setLoading(true);
        const res = await apiFetch('/api/v1/leaves/apply', {
            method: 'POST',
            body: JSON.stringify({
                leaveTypeId: selectedTypeId,
                startDate,
                endDate,
                totalDays: parseFloat(totalDays) || 1,
                sessionType,
                reason,
            }),
        });
        setLoading(false);

        if (res.success) {
            Alert.alert('Success', 'Leave application submitted successfully');
            setReason('');
            onSuccess();
            onClose();
        } else {
            Alert.alert('Failed to Apply', res.error || 'Server error');
        }
    };

    return (
        <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={styles.modalCard}>
                    <View style={styles.headerRow}>
                        <Text style={styles.title}>Apply for Leave</Text>
                        <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                            <Text style={styles.closeText}>✕</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView contentContainerStyle={styles.form}>
                        {/* Leave Type Selector Chips */}
                        <Text style={styles.label}>LEAVE TYPE</Text>
                        <View style={styles.typeChips}>
                            {leaveTypes.map((lt) => {
                                const isSelected = (selectedTypeId || leaveTypes[0]?.id) === lt.id;
                                return (
                                    <TouchableOpacity
                                        key={lt.id}
                                        style={[styles.chip, isSelected && styles.chipActive]}
                                        onPress={() => setSelectedTypeId(lt.id)}
                                    >
                                        <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                                            {lt.name} ({lt.code})
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Dates */}
                        <View style={styles.row}>
                            <View style={styles.flex1}>
                                <Text style={styles.label}>FROM DATE</Text>
                                <TextInput
                                    style={styles.input}
                                    value={startDate}
                                    onChangeText={setStartDate}
                                    placeholder="YYYY-MM-DD"
                                />
                            </View>
                            <View style={styles.flex1}>
                                <Text style={styles.label}>TO DATE</Text>
                                <TextInput
                                    style={styles.input}
                                    value={endDate}
                                    onChangeText={setEndDate}
                                    placeholder="YYYY-MM-DD"
                                />
                            </View>
                        </View>

                        {/* Days & Session */}
                        <View style={styles.row}>
                            <View style={styles.flex1}>
                                <Text style={styles.label}>TOTAL DAYS</Text>
                                <TextInput
                                    style={styles.input}
                                    value={totalDays}
                                    onChangeText={setTotalDays}
                                    keyboardType="numeric"
                                />
                            </View>
                            <View style={styles.flex1}>
                                <Text style={styles.label}>SESSION</Text>
                                <TextInput
                                    style={styles.input}
                                    value={sessionType}
                                    onChangeText={setSessionType}
                                    placeholder="Full Day / 1st Half / 2nd Half"
                                />
                            </View>
                        </View>

                        {/* Reason */}
                        <Text style={styles.label}>REASON *</Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            value={reason}
                            onChangeText={setReason}
                            placeholder="Explain why you are taking leave..."
                            multiline
                            numberOfLines={3}
                        />

                        {/* Submit Button */}
                        <View style={styles.actionRow}>
                            <ActionButton
                                title="Cancel"
                                variant="secondary"
                                size="md"
                                style={styles.btnFlex}
                                onPress={onClose}
                            />
                            <ActionButton
                                title="Submit Request"
                                variant="primary"
                                size="md"
                                style={styles.btnFlex}
                                loading={loading}
                                onPress={handleSubmit}
                            />
                        </View>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        backgroundColor: colors.surface,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 20,
        maxHeight: '90%',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    closeText: {
        fontSize: 18,
        color: colors.textMuted,
        fontWeight: '700',
    },
    form: {
        paddingBottom: 20,
    },
    label: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.textSecondary,
        marginBottom: 6,
        marginTop: 10,
    },
    typeChips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    chip: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    chipActive: {
        backgroundColor: colors.primaryLight,
        borderColor: colors.primary,
    },
    chipText: {
        fontSize: 12,
        color: colors.textSecondary,
        fontWeight: '500',
    },
    chipTextActive: {
        color: colors.primary,
        fontWeight: '700',
    },
    row: {
        flexDirection: 'row',
        gap: 10,
    },
    flex1: {
        flex: 1,
    },
    input: {
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 14,
        color: colors.textPrimary,
    },
    textArea: {
        height: 80,
        textAlignVertical: 'top',
    },
    actionRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 20,
    },
    btnFlex: {
        flex: 1,
    },
});
