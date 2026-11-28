
import React, { useEffect, useState, useRef } from 'react';
import {
    ActivityIndicator,
    Alert,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    KeyboardAvoidingView,
    Platform,
    Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';

import apiClient, { uploadLeaveAttachment } from '../../api/client';
import { colors } from '../../constants/theme';
import DatePickerField from '../../components/DatePickerField';

export default function EditLeaveRequestScreen({
    navigation,
    route,
}: {
    navigation: any;
    route: any;
}) {
    const scrollViewRef = useRef<any>(null);
    const leaveId = route.params?.leaveId || route.params?.leave?.id;

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
    const [selectedTypeId, setSelectedTypeId] = useState('');

    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [totalDays, setTotalDays] = useState('');
    const [reason, setReason] = useState('');
    const [isUnpaid, setIsUnpaid] = useState(false);

    const [attachment, setAttachment] = useState<any>(null);
    const [existingAttachmentUrl, setExistingAttachmentUrl] =
        useState<string | null>(null);

    const [returnComment, setReturnComment] = useState('');

    useEffect(() => {
        loadLeaveRequest();
    }, [leaveId]);

    const loadLeaveRequest = async () => {
        if (!leaveId) {
            Alert.alert('Error', 'Leave request ID is missing.');
            navigation.goBack();
            return;
        }

        try {
            setLoading(true);

            const [leaveRes, typesRes] = await Promise.all([
                apiClient.get(`/leaves/detail/${leaveId}`),
                apiClient.get('/leaves/types'),
            ]);

            const leave = leaveRes.data;
            const types = Array.isArray(typesRes.data)
                ? typesRes.data
                : [];

            if (leave.status !== 'Returned') {
                Alert.alert(
                    'Cannot edit',
                    'Only returned leave requests can be edited.',
                );
                navigation.goBack();
                return;
            }

            setLeaveTypes(types);
            setSelectedTypeId(leave.leaveTypeId || leave.leaveType?.id || '');

            setStartDate(String(leave.startDate || '').slice(0, 10));
            setEndDate(String(leave.endDate || '').slice(0, 10));
            setTotalDays(String(leave.totalDays || ''));

            const originalReason = leave.reason || '';
            const unpaid = originalReason.startsWith('[Unpaid/LOP]');

            setIsUnpaid(unpaid);

            // Remove the unpaid prefix and returned-by-approver prefix
            const cleanReason = originalReason
                .replace(/^\[Unpaid\/LOP\]\s*/, '')
                .replace(/^\[Returned by Approver:.*?\]\s*/, '');

            setReason(cleanReason);

            setExistingAttachmentUrl(leave.attachmentUrl || null);

            const commentMatch = originalReason.match(
                /^\[Returned by Approver: (.*?)\]/
            );
            setReturnComment(commentMatch?.[1] || '');

        } catch (error: any) {
            Alert.alert(
                'Error',
                error.response?.data?.message ||
                'Could not load this leave request.',
            );
            navigation.goBack();
        } finally {
            setLoading(false);
        }
    };

    const handlePickDocument = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['application/pdf', 'image/*'],
                copyToCacheDirectory: true,
            });

            if (!result.canceled && result.assets?.length) {
                setAttachment(result.assets[0]);
            }
        } catch {
            Alert.alert('Error', 'Could not select attachment.');
        }
    };

    const handleResubmit = async () => {
        if (!selectedTypeId || !startDate || !endDate || !reason.trim()) {
            Alert.alert(
                'Missing fields',
                'Please complete leave type, dates and reason.',
            );
            return;
        }

        if (new Date(endDate) < new Date(startDate)) {
            Alert.alert('Invalid dates', 'End date cannot be before start date.');
            return;
        }

        const days = Number(totalDays);

        if (!Number.isFinite(days) || days <= 0) {
            Alert.alert('Invalid duration', 'Enter a valid number of leave days.');
            return;
        }

        try {
            setSubmitting(true);

            let attachmentUrl = existingAttachmentUrl;

            if (attachment) {
                attachmentUrl = await uploadLeaveAttachment(attachment);
            }

            const payload = {
                leaveTypeId: selectedTypeId,
                startDate,
                endDate,
                totalDays: days,
                sessionType: 'Full Day',
                reason: reason.trim(),
                isUnpaid,
                attachmentUrl,
            };

            const response = await apiClient.post(
                `/leaves/${leaveId}/resubmit`,
                payload,
            );

            Alert.alert(
                'Successfully resubmitted',
                response.data?.message ||
                'Your leave request has been sent for approval again.',
                [
                    {
                        text: 'OK',
                        onPress: () => {
                            navigation.navigate('Leave');
                        },
                    },
                ],
            );
        } catch (error: any) {
            const message =
                error.response?.data?.message ||
                'Could not resubmit your leave request.';

            Alert.alert(
                'Resubmission failed',
                Array.isArray(message) ? message.join('\n') : message,
            );
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.center}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.loadingText}>
                    Loading leave request...
                </Text>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={0}
            >
                <ScrollView
                    ref={scrollViewRef}
                    contentContainerStyle={[styles.container, { paddingBottom: 160 }]}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                <TouchableOpacity
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                >
                    <Text style={styles.backText}>‹ Back</Text>
                </TouchableOpacity>

                <Text style={styles.title}>Edit Leave Request</Text>
                <Text style={styles.subtitle}>
                    Update the details requested by your approver and
                    resubmit your application.
                </Text>

                {returnComment ? (
                    <View style={styles.returnCard}>
                        <Text style={styles.returnTitle}>
                            Request sent back for clarification
                        </Text>
                        <Text style={styles.returnReason}>
                            {returnComment}
                        </Text>
                    </View>
                ) : null}

                <Text style={styles.label}>LEAVE TYPE *</Text>

                <View style={styles.typeContainer}>
                    {leaveTypes.map((type) => (
                        <TouchableOpacity
                            key={type.id}
                            style={[
                                styles.typeChip,
                                selectedTypeId === type.id &&
                                styles.typeChipActive,
                            ]}
                            onPress={() => setSelectedTypeId(type.id)}
                        >
                            <Text
                                style={[
                                    styles.typeText,
                                    selectedTypeId === type.id &&
                                    styles.typeTextActive,
                                ]}
                            >
                                {type.name}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>

                <DatePickerField
                    label="START DATE"
                    value={startDate}
                    onChange={setStartDate}
                    minDate={
                        leaveTypes.find((t) => t.id === selectedTypeId)?.backdateDays != null
                            ? (() => {
                                const d = new Date();
                                d.setDate(d.getDate() - Number(leaveTypes.find((t) => t.id === selectedTypeId)?.backdateDays));
                                return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                            })()
                            : undefined
                    }
                    required={true}
                />

                <DatePickerField
                    label="END DATE"
                    value={endDate}
                    onChange={setEndDate}
                    minDate={startDate}
                    required={true}
                />

                <Text style={styles.label}>TOTAL WORKING DAYS *</Text>
                <TextInput
                    style={styles.input}
                    value={totalDays}
                    onChangeText={setTotalDays}
                    keyboardType="decimal-pad"
                    placeholder="Number of days"
                />

                <Text style={styles.label}>REASON *</Text>
                <TextInput
                    style={[styles.input, styles.reasonInput]}
                    value={reason}
                    onChangeText={setReason}
                    placeholder="Explain your reason for leave..."
                    multiline
                    textAlignVertical="top"
                    onFocus={() => {
                        setTimeout(() => {
                            scrollViewRef.current?.scrollToEnd({ animated: true });
                        }, 150);
                    }}
                />

                <View style={styles.switchRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.switchTitle}>
                            Loss of Pay
                        </Text>
                        <Text style={styles.switchSubtitle}>
                            Apply as unpaid leave
                        </Text>
                    </View>

                    <Switch
                        value={isUnpaid}
                        onValueChange={setIsUnpaid}
                    />
                </View>

                <Text style={styles.label}>ATTACHMENT</Text>

                <TouchableOpacity
                    style={styles.attachButton}
                    onPress={handlePickDocument}
                >
                    <Text style={styles.attachText}>
                        {attachment
                            ? attachment.name
                            : existingAttachmentUrl
                                ? 'Existing attachment available · Replace'
                                : '＋ Upload certificate / document'}
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[
                        styles.submitButton,
                        submitting && { opacity: 0.6 },
                    ]}
                    onPress={handleResubmit}
                    disabled={submitting}
                >
                    {submitting ? (
                        <ActivityIndicator color="#fff" />
                    ) : (
                        <Text style={styles.submitText}>
                            Resubmit Leave Request
                        </Text>
                    )}
                </TouchableOpacity>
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
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.background,
    },
    loadingText: {
        marginTop: 12,
        color: '#64748b',
    },
    container: {
        padding: 20,
        paddingBottom: 40,
    },
    backButton: {
        marginBottom: 18,
    },
    backText: {
        color: '#2563eb',
        fontSize: 15,
        fontWeight: '600',
    },
    title: {
        fontSize: 25,
        fontWeight: '800',
        color: '#111827',
    },
    subtitle: {
        color: '#64748b',
        marginTop: 7,
        marginBottom: 22,
        lineHeight: 20,
    },
    returnCard: {
        backgroundColor: '#fff7ed',
        borderColor: '#fed7aa',
        borderWidth: 1,
        padding: 14,
        borderRadius: 12,
        marginBottom: 22,
    },
    returnTitle: {
        color: '#9a3412',
        fontWeight: '700',
        marginBottom: 6,
    },
    returnReason: {
        color: '#7c2d12',
        lineHeight: 20,
    },
    label: {
        fontSize: 11,
        fontWeight: '800',
        color: '#64748b',
        marginTop: 18,
        marginBottom: 9,
    },
    input: {
        backgroundColor: '#fff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 10,
        padding: 13,
        color: '#111827',
        fontSize: 14,
    },
    reasonInput: {
        minHeight: 105,
    },
    typeContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 9,
    },
    typeChip: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 20,
        backgroundColor: '#f1f5f9',
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    typeChipActive: {
        backgroundColor: '#dbeafe',
        borderColor: '#2563eb',
    },
    typeText: {
        color: '#475569',
        fontWeight: '600',
    },
    typeTextActive: {
        color: '#1d4ed8',
    },
    switchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 22,
        padding: 14,
        backgroundColor: '#fff',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    switchTitle: {
        fontWeight: '700',
        color: '#111827',
    },
    switchSubtitle: {
        color: '#64748b',
        fontSize: 12,
        marginTop: 3,
    },
    attachButton: {
        padding: 15,
        borderRadius: 10,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#94a3b8',
        backgroundColor: '#fff',
    },
    attachText: {
        color: '#2563eb',
        fontWeight: '600',
    },
    submitButton: {
        marginTop: 30,
        backgroundColor: '#2563eb',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
    },
    submitText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '800',
    },
});
