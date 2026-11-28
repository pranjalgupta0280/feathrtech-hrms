// frontend/src/screens/EditLeaveTypeScreen.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    Text,
    View,
    ScrollView,
    TouchableOpacity,
    TextInput,
    Switch,
    ActivityIndicator,
    Alert,
    Modal,
    Platform,
    KeyboardAvoidingView,
    Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import apiClient from '../../api/client';
import DatePickerField from '../../components/DatePickerField';

export default function EditLeaveTypeScreen({
    navigation,
    route,
}: {
    navigation?: any;
    route?: any;
}) {
    const scrollViewRef = useRef<any>(null);
    const [keyboardHeight, setKeyboardHeight] = useState(0);

    useEffect(() => {
        const showSub = Keyboard.addListener(
            Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
            (e) => {
                const h = e?.endCoordinates ? e.endCoordinates.height : 320;
                setKeyboardHeight(h);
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

    const scrollToInput = useCallback((yOffset?: number) => {
        setTimeout(() => {
            if (typeof yOffset === 'number') {
                scrollViewRef.current?.scrollTo({ y: yOffset, animated: true });
            } else {
                scrollViewRef.current?.scrollToEnd({ animated: true });
            }
        }, 150);
    }, []);

    const leaveTypeId = route?.params?.leaveTypeId as string | undefined;

    const isEditMode = Boolean(leaveTypeId);

    // Form states matching SCR-AD-02 screenshot
    const [name, setName] = useState(isEditMode ? '' : '');
    const [code, setCode] = useState(isEditMode ? '' : '');
    const [entitlement, setEntitlement] = useState('15');
    const [accrual, setAccrual] = useState('Monthly');

    // Rules toggles
    const [isPaid, setIsPaid] = useState(true);
    const [halfDayAllowed, setHalfDayAllowed] = useState(true);
    const [carryForward, setCarryForward] = useState(true);
    const [carryForwardCap, setCarryForwardCap] = useState('30');
    const [sandwichRule, setSandwichRule] = useState(false);
    const [documentRequired, setDocumentRequired] = useState(false);

    // Numeric limits
    const [noticeDays, setNoticeDays] = useState('7');
    const [maxPerReq, setMaxPerReq] = useState('');
    const [backdateDays, setBackdateDays] = useState('0');

    // Effective from
    const [effectiveFrom, setEffectiveFrom] = useState('yyyy-mm-dd');

    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);

    // Pickers
    const [isAccrualModalVisible, setIsAccrualModalVisible] = useState(false);

    useEffect(() => {
        if (isEditMode && leaveTypeId) {
            loadLeaveType(leaveTypeId);
        }
    }, [isEditMode, leaveTypeId]);

    const loadLeaveType = async (id: string) => {
        try {
            setLoading(true);

            // Fetch the selected leave type from the backend
            const res = await apiClient.get(`/leaves/types/${id}`);

            // Your GET endpoint returns the leave type directly.
            // The fallback also supports a wrapped response.
            const d = res.data?.leaveType ?? res.data;

            if (!d) {
                throw new Error('Leave type not found');
            }

            // 1. Basic details
            setName(d.name ?? '');
            setCode(d.code ?? '');

            // 2. Entitlement and accrual
            // setEntitlement(
            //     String(d.entitlement ?? d.defaultQuota ?? 15)
            // );
            // setAccrual(d.accrual ?? 'Monthly');

            // 3. Rules
            setIsPaid(d.isPaid ?? true);
            setHalfDayAllowed(d.halfDayAllowed ?? true);
            setCarryForward(d.carryForward ?? false);

            setCarryForwardCap(
                String(d.carryForwardCap ?? 30)
            );

            setSandwichRule(d.sandwichRule ?? false);

            setDocumentRequired(
                d.documentRequired ?? d.requiresAttachment ?? false
            );

            // 4. Numeric limits
            setNoticeDays(String(d.noticeDays ?? 7));

            setMaxPerReq(
                d.maxDaysPerRequest == null
                    ? ''
                    : String(d.maxDaysPerRequest)
            );

            setBackdateDays(String(d.backdateDays ?? 0));

            // Effective date
            setEffectiveFrom(
                d.effectiveFrom
                    ? String(d.effectiveFrom).slice(0, 10)
                    : '2027-01-01'
            );

        } catch (err: any) {
            const message =
                err.response?.data?.message ||
                err.message ||
                'Failed to load leave type';

            Alert.alert(
                'Error',
                Array.isArray(message) ? message.join(', ') : message
            );

        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        if (!name.trim() || !code.trim()) {
            Alert.alert('Required Fields', 'Please enter Name and Code.');
            return;
        }

        try {
            setSaving(true);
            const payload = {
                name: name.trim(),
                code: code.trim(),
                entitlement: parseFloat(entitlement) || 15,
                // accrual,
                isPaid,
                halfDayAllowed,
                carryForward,
                carryForwardCap: parseInt(carryForwardCap, 10) || 30,
                sandwichRule,
                documentRequired,
                noticeDays: parseInt(noticeDays, 10) || 0,
                maxDaysPerRequest: maxPerReq ? parseInt(maxPerReq, 10) : null,
                backdateDays: parseInt(backdateDays, 10) || 0,
                effectiveFrom,
            };

            if (isEditMode) {
                await apiClient.patch(`/leaves/types/${leaveTypeId || code}`, payload);
                Alert.alert('Success', `Leave type '${name}' updated successfully.`);
            } else {
                await apiClient.post('/leaves/types', payload);
                Alert.alert('Success', `Leave type '${name}' created successfully.`);
            }
            if (navigation) navigation.goBack();
        } catch (err: any) {
            const msg = err.response?.data?.message || err.message || 'Failed to update leave type';
            Alert.alert('Error', Array.isArray(msg) ? msg.join(', ') : msg);
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = () => {
        Alert.alert(
            'Delete Leave Type',
            `Are you sure you want to permanently delete "${name || code}"? This will remove this leave type and its allocated balances.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setDeleting(true);
                            await apiClient.delete(`/leaves/types/${leaveTypeId || code}`);
                            Alert.alert('Deleted', `Leave type "${name || code}" deleted successfully.`);
                            if (navigation) navigation.goBack();
                        } catch (err: any) {
                            const msg = err.response?.data?.message || err.message || 'Failed to delete leave type';
                            Alert.alert('Error', Array.isArray(msg) ? msg.join(', ') : msg);
                        } finally {
                            setDeleting(false);
                        }
                    },
                },
            ]
        );
    };

    return (
        <SafeAreaView className="flex-1 bg-[#f8fafc]">
            <KeyboardAvoidingView
                className="flex-1"
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
            >
                <ScrollView
                    ref={scrollViewRef}
                    className="flex-1"
                    contentContainerClassName="px-[16px] pt-[8px] pb-[24px]" contentContainerStyle={{ paddingBottom: keyboardHeight > 0 ? keyboardHeight + 100 : 160 }}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* 1. TOP HEADER: Back arrow + Title + Subtitle */}
                    <View className="flex-row items-center mb-[12px]">
                        <TouchableOpacity
                            className="w-[34px] h-[34px] items-center justify-center mr-[6px]"
                            onPress={() => navigation?.goBack()}
                            activeOpacity={0.7}
                        >
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M15 18l-6-6 6-6" />
                            </Svg>
                        </TouchableOpacity>
                        <View className="flex-1">
                            <Text className="text-[20px] font-extrabold text-[#0f172a]" style={{ letterSpacing: -0.4 }}>{isEditMode ? 'Edit leave type' : 'Create leave type'}</Text>
                            <Text className="text-[12px] font-medium text-[#64748b] mt-[1px]">Admin · Leave types</Text>
                        </View>
                        {/* {isEditMode && (
                        <TouchableOpacity
                            style={styles.headerDeleteButton}
                            onPress={handleDelete}
                            disabled={deleting}
                            activeOpacity={0.7}
                        >
                            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" />
                            </Svg>
                        </TouchableOpacity>
                    )} */}
                    </View>

                    {/* 2. NOTICE CALLOUT BANNER (Soft blue container) */}
                    <View className="bg-[#f0f9ff] rounded-[10px] px-[14px] py-[12px] border border-[#bae6fd] mb-[16px]">
                        <Text className="text-[12px] text-[#0369a1] leading-[17px] font-medium">
                            Changes apply from the effective date. Approved requests are not recalculated.
                        </Text>
                    </View>

                    {/* 3. SECTION: BASICS */}
                    <Text className="text-[11px] font-bold text-[#64748b] tracking-[0.5px] mb-[8px]">BASICS</Text>

                    {/* Name & Code Row */}
                    <View className="flex-row gap-[10px]">
                        <View className="flex-[2]">
                            <Text className="text-[10px] font-bold text-[#64748b] mb-[6px]">NAME *</Text>
                            <TextInput
                                className="bg-[#ffffff] border border-[#cbd5e1] rounded-[10px] px-[12px] py-[9px] text-[13.5px] font-semibold text-[#0f172a]"
                                value={name}
                                onChangeText={setName}
                                placeholder="Earned Leave"
                                placeholderTextColor="#94a3b8"
                            />
                        </View>
                        <View className="flex-1">
                            <Text className="text-[10px] font-bold text-[#64748b] mb-[6px]">CODE *</Text>
                            <TextInput
                                className="bg-[#ffffff] border border-[#cbd5e1] rounded-[10px] px-[12px] py-[9px] text-[13.5px] font-semibold text-[#0f172a]"
                                value={code}
                                onChangeText={setCode}
                                placeholder="EL"
                                placeholderTextColor="#94a3b8"
                                autoCapitalize="characters"
                            />
                        </View>
                    </View>

                    {/* Entitlement & Accrual Row */}
                    <View className="flex-row gap-[10px] mt-[12px]">
                        <View className="flex-1">
                            <Text className="text-[10px] font-bold text-[#64748b] mb-[6px]">ENTITLEMENT *</Text>
                            <View className="flex-row items-center bg-[#ffffff] border border-[#cbd5e1] rounded-[10px] px-[12px] py-[7px]">
                                <TextInput
                                    className="flex-1 text-[13.5px] font-bold text-[#0f172a] p-0"
                                    value={entitlement}
                                    onChangeText={setEntitlement}
                                    keyboardType="numeric"
                                    placeholder="15"
                                    onFocus={() => scrollToInput(120)}
                                />
                                <Text className="text-[11px] font-medium text-[#64748b]">days / yr</Text>
                            </View>
                        </View>

                        {/* <View style={styles.colFlex1}>
                            <Text style={styles.inputLabel}>ACCRUAL *</Text>
                            <TouchableOpacity
                                style={styles.dropdownBox}
                                onPress={() => setIsAccrualModalVisible(true)}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.dropdownValText}>{accrual}</Text>
                                <Text style={styles.dropdownArrow}>▼</Text>
                            </TouchableOpacity>
                        </View> */}
                    </View>

                    {/* 4. SECTION: RULES CARD */}
                    <Text className="text-[11px] font-bold text-[#64748b] tracking-[0.5px] mb-[8px] mt-[20px]">RULES</Text>
                    <View className="bg-[#ffffff] rounded-[14px] border border-[#e2e8f0] px-[14px] mb-[16px]">
                        {/* Rule 1: Paid */}
                        <View className="flex-row items-center justify-between py-[11px]">
                            <Text className="text-[13px] font-semibold text-[#0f172a]">Paid</Text>
                            <Switch
                                value={isPaid}
                                onValueChange={setIsPaid}
                                trackColor={{ false: '#e2e8f0', true: '#10b981' }}
                                thumbColor="#ffffff"
                            />
                        </View>

                        {/* Rule 2: Half-day allowed */}
                        <View className="flex-row items-center justify-between py-[11px] border-t border-[#f1f5f9]">
                            <Text className="text-[13px] font-semibold text-[#0f172a]">Half-day allowed</Text>
                            <Switch
                                value={halfDayAllowed}
                                onValueChange={setHalfDayAllowed}
                                trackColor={{ false: '#e2e8f0', true: '#10b981' }}
                                thumbColor="#ffffff"
                            />
                        </View>

                        {/* Rule 3: Carry forward */}
                        <View className="flex-row items-center justify-between py-[11px] border-t border-[#f1f5f9]">
                            <View>
                                <Text className="text-[13px] font-semibold text-[#0f172a]">Carry forward</Text>
                                <Text className="text-[11px] text-[#64748b] mt-[1px]">Cap {carryForwardCap} days</Text>
                            </View>
                            <Switch
                                value={carryForward}
                                onValueChange={setCarryForward}
                                trackColor={{ false: '#e2e8f0', true: '#10b981' }}
                                thumbColor="#ffffff"
                            />
                        </View>

                        {/* Rule 4: Sandwich rule */}
                        <View className="flex-row items-center justify-between py-[11px] border-t border-[#f1f5f9]">
                            <Text className="text-[13px] font-semibold text-[#0f172a]">Sandwich rule</Text>
                            <Switch
                                value={sandwichRule}
                                onValueChange={setSandwichRule}
                                trackColor={{ false: '#e2e8f0', true: '#10b981' }}
                                thumbColor="#ffffff"
                            />
                        </View>

                        {/* Rule 5: Document required */}
                        <View className="flex-row items-center justify-between py-[11px] border-t border-[#f1f5f9]">
                            <Text className="text-[13px] font-semibold text-[#0f172a]">Document required</Text>
                            <Switch
                                value={documentRequired}
                                onValueChange={setDocumentRequired}
                                trackColor={{ false: '#e2e8f0', true: '#10b981' }}
                                thumbColor="#ffffff"
                            />
                        </View>
                    </View>

                    {/* 5. NUMERIC LIMITS ROW: NOTICE, MAX/REQ, BACKDATE */}
                    <View className="flex-row gap-[8px] mb-[4px]">
                        {/* Notice */}
                        <View className="flex-1">
                            <Text className="text-[10px] font-bold text-[#64748b] mb-[6px]">NOTICE</Text>
                            <View className="flex-row items-center bg-[#ffffff] border border-[#cbd5e1] rounded-[10px] px-[12px] py-[7px]">
                                <TextInput
                                    className="flex-1 text-[13.5px] font-bold text-[#0f172a] p-0"
                                    value={noticeDays}
                                    onChangeText={setNoticeDays}
                                    keyboardType="numeric"
                                    onFocus={() => scrollToInput(360)}
                                />
                                <Text className="text-[11px] font-medium text-[#64748b]">days</Text>
                            </View>
                        </View>

                        {/* Max / Req */}
                        <View className="flex-1">
                            <Text className="text-[10px] font-bold text-[#64748b] mb-[6px]">MAX / REQ</Text>
                            <View className="flex-row items-center bg-[#ffffff] border border-[#cbd5e1] rounded-[10px] px-[12px] py-[7px]">
                                <TextInput
                                    className="flex-1 text-[13.5px] font-bold text-[#0f172a] p-0"
                                    value={maxPerReq}
                                    onChangeText={setMaxPerReq}
                                    keyboardType="numeric"
                                    placeholder="—"
                                    placeholderTextColor="#94a3b8"
                                    onFocus={() => scrollToInput(360)}
                                />
                                <Text className="text-[11px] font-medium text-[#64748b]">days</Text>
                            </View>
                        </View>

                        {/* Backdate */}
                        <View className="flex-1">
                            <Text className="text-[10px] font-bold text-[#64748b] mb-[6px]">BACKDATE</Text>
                            <View className="flex-row items-center bg-[#ffffff] border border-[#cbd5e1] rounded-[10px] px-[12px] py-[7px]">
                                <TextInput
                                    className="flex-1 text-[13.5px] font-bold text-[#0f172a] p-0"
                                    value={backdateDays}
                                    onChangeText={setBackdateDays}
                                    keyboardType="numeric"
                                    onFocus={() => scrollToInput(360)}
                                />
                                <Text className="text-[11px] font-medium text-[#64748b]">days</Text>
                            </View>
                        </View>
                    </View>

                    {/* 6. EFFECTIVE FROM */}
                    <View className="mt-[18px]">
                        <DatePickerField
                            label="EFFECTIVE FROM"
                            value={effectiveFrom}
                            onChange={setEffectiveFrom}
                            required={true}
                        />
                    </View>

                    {/* 7.5. DANGER ZONE: Delete Leave Type */}
                    {isEditMode && (
                        <View className="mt-[24px] mb-[4px]">
                            <Text className="text-[11px] font-bold text-[#dc2626] tracking-[0.5px] mb-[8px]">DANGER ZONE</Text>
                            <TouchableOpacity
                                className={`flex-row items-center justify-between bg-[#ffffff] rounded-[12px] p-[14px] border-[1.5px] border-[#fca5a5] ${(deleting) ? "opacity-[0.6]" : ''}`}
                                onPress={handleDelete}
                                disabled={deleting}
                                activeOpacity={0.8}
                            >
                                <View className="flex-1 mr-[12px]">
                                    <Text className="text-[13px] font-bold text-[#dc2626]">Delete this leave type</Text>
                                    <Text className="text-[11px] text-[#64748b] mt-[2px]">
                                        Permanently remove {name || 'this leave type'} ({code}) and all its allocated quotas.
                                    </Text>
                                </View>
                                {deleting ? (
                                    <ActivityIndicator size="small" color="#ef4444" />
                                ) : (
                                    <View className="bg-[#fee2e2] rounded-[8px] px-[12px] py-[6px]">
                                        <Text className="text-[12px] font-bold text-[#dc2626]">Delete</Text>
                                    </View>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* 8. BOTTOM ACTION BUTTONS: Cancel & Save */}
                    <View className="flex-row gap-[12px] mt-[24px]">
                        <TouchableOpacity
                            className="flex-1 bg-[#ffffff] border-[1.5px] border-[#0284c7] rounded-[12px] py-[12px] items-center justify-center"
                            onPress={() => navigation?.goBack()}
                            activeOpacity={0.8}
                        >
                            <Text className="text-[14px] font-bold text-[#0284c7]">Cancel</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            className={`flex-[1.4] bg-[#0284c7] rounded-[12px] py-[12px] items-center justify-center ${(saving) ? "opacity-[0.7]" : ''}`}
                            onPress={handleSave}
                            disabled={saving}
                            activeOpacity={0.8}
                        >
                            {saving ? (
                                <ActivityIndicator color="#ffffff" />
                            ) : (
                                <Text className="text-[14px] font-bold text-[#ffffff]">{isEditMode ? 'Save changes' : 'Create leave type'}</Text>
                            )}
                        </TouchableOpacity>
                    </View>

                    <View className="h-[30px]" />
                </ScrollView>
            </KeyboardAvoidingView>

            {/* ACCRUAL MODAL */}
            {/* <Modal
                    visible={isAccrualModalVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setIsAccrualModalVisible(false)}
                >
                    <TouchableOpacity
                        style={styles.modalBackdrop}
                        activeOpacity={1}
                        onPress={() => setIsAccrualModalVisible(false)}
                    >
                        <View style={styles.pickerModalCard}>
                            <Text style={styles.modalHeading}>Select Accrual Frequency</Text>
                            {['Monthly', 'Yearly upfront', 'Quarterly', 'On event'].map((opt) => (
                                <TouchableOpacity
                                    key={opt}
                                    style={[styles.pickerRow, accrual === opt && styles.pickerRowActive]}
                                    onPress={() => {
                                        setAccrual(opt);
                                        setIsAccrualModalVisible(false);
                                    }}
                                >
                                    <Text style={[styles.pickerText, accrual === opt && styles.pickerTextActive]}>
                                        {opt}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </TouchableOpacity>
                </Modal> */}
        </SafeAreaView>
    );
}


