
import React, { useEffect, useState, useRef } from 'react';
import {
    ActivityIndicator,
    Alert,
    ScrollView,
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
            <SafeAreaView className="flex-1 justify-center items-center" style={{ backgroundColor: colors.background }}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text className="mt-[12px] text-[#64748b]">
                    Loading leave request...
                </Text>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView className="flex-1" style={{ backgroundColor: colors.background }}>
            <KeyboardAvoidingView
                className="flex-1"
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={0}
            >
                <ScrollView
                    ref={scrollViewRef}
                    contentContainerClassName="p-[20px] pb-[160px]"
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        className="mb-[18px]"
                    >
                        <Text className="text-[#2563eb] text-[15px] font-semibold">‹ Back</Text>
                    </TouchableOpacity>

                    <Text className="text-[25px] font-extrabold text-[#111827]">Edit Leave Request</Text>
                    <Text className="text-[#64748b] mt-[7px] mb-[22px] leading-[20px]">
                        Update the details requested by your approver and
                        resubmit your application.
                    </Text>

                    {returnComment ? (
                        <View className="bg-[#fff7ed] border-[#fed7aa] border p-[14px] rounded-[12px] mb-[22px]">
                            <Text className="text-[#9a3412] font-bold mb-[6px]">
                                Request sent back for clarification
                            </Text>
                            <Text className="text-[#7c2d12] leading-[20px]">
                                {returnComment}
                            </Text>
                        </View>
                    ) : null}

                    <Text className="text-[11px] font-extrabold text-[#64748b] mt-[18px] mb-[9px]">LEAVE TYPE *</Text>

                    <View className="flex-row flex-wrap gap-[9px]">
                        {leaveTypes.map((type) => (
                            <TouchableOpacity
                                key={type.id}
                                className={`px-[14px] py-[10px] rounded-[20px] bg-[#f1f5f9] border border-[#e2e8f0] ${(selectedTypeId === type.id) ? "bg-[#dbeafe] border-[#2563eb]" : ''}`}
                                onPress={() => setSelectedTypeId(type.id)}
                            >
                                <Text
                                    className={`text-[#475569] font-semibold ${(selectedTypeId === type.id) ? "text-[#1d4ed8]" : ''}`}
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

                    <Text className="text-[11px] font-extrabold text-[#64748b] mt-[18px] mb-[9px]">TOTAL WORKING DAYS *</Text>
                    <TextInput
                        className="bg-[#fff] border border-[#e2e8f0] rounded-[10px] p-[13px] text-[#111827] text-[14px]"
                        value={totalDays}
                        onChangeText={setTotalDays}
                        keyboardType="decimal-pad"
                        placeholder="Number of days"
                    />

                    <Text className="text-[11px] font-extrabold text-[#64748b] mt-[18px] mb-[9px]">REASON *</Text>
                    <TextInput
                        className="bg-[#fff] border border-[#e2e8f0] rounded-[10px] p-[13px] text-[#111827] text-[14px] min-h-[105px]"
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

                    <View className="flex-row items-center mt-[22px] p-[14px] bg-[#fff] rounded-[10px] border border-[#e2e8f0]">
                        <View className="flex-1">
                            <Text className="font-bold text-[#111827]">
                                Loss of Pay
                            </Text>
                            <Text className="text-[#64748b] text-[12px] mt-[3px]">
                                Apply as unpaid leave
                            </Text>
                        </View>

                        <Switch
                            value={isUnpaid}
                            onValueChange={setIsUnpaid}
                        />
                    </View>

                    <Text className="text-[11px] font-extrabold text-[#64748b] mt-[18px] mb-[9px]">ATTACHMENT</Text>

                    <TouchableOpacity
                        className="p-[15px] rounded-[10px] border-dashed border-[#94a3b8] bg-[#fff]"
                        onPress={handlePickDocument}
                    >
                        <Text className="text-[#2563eb] font-semibold">
                            {attachment
                                ? attachment.name
                                : existingAttachmentUrl
                                    ? 'Existing attachment available · Replace'
                                    : '＋ Upload certificate / document'}
                        </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className={`mt-[30px] bg-[#2563eb] rounded-[12px] p-[16px] items-center ${(submitting) ? "opacity-[0.6]" : ''}`}
                        onPress={handleResubmit}
                        disabled={submitting}
                    >
                        {submitting ? (
                            <ActivityIndicator color="#fff" />
                        ) : (
                            <Text className="text-[#fff] text-[15px] font-extrabold">
                                Resubmit Leave Request
                            </Text>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}


