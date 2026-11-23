// frontend/src/screens/EditLeaveTypeScreen.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    StyleSheet,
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

    // Workflow & Effective from
    const [approvalWorkflow, setApprovalWorkflow] = useState('RM; HR if more than 5 days');
    const [effectiveFrom, setEffectiveFrom] = useState('yyyy-mm-dd');

    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);

    // Pickers
    const [isAccrualModalVisible, setIsAccrualModalVisible] = useState(false);
    const [isWorkflowModalVisible, setIsWorkflowModalVisible] = useState(false);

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

            // 5. Approval workflow and effective date
            setApprovalWorkflow(
                d.approvalWorkflow ?? 'RM; HR if more than 5 days'
            );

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
                approvalWorkflow,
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
        <SafeAreaView style={styles.safeArea}>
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
                        { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 100 : 160 }
                    ]}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* 1. TOP HEADER: Back arrow + Title + Subtitle */}
                    <View style={styles.headerRow}>
                        <TouchableOpacity
                            style={styles.backButton}
                            onPress={() => navigation?.goBack()}
                            activeOpacity={0.7}
                        >
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                                <Path d="M15 18l-6-6 6-6" />
                            </Svg>
                        </TouchableOpacity>
                        <View style={styles.headerTitleBox}>
                            <Text style={styles.headerTitle}>{isEditMode ? 'Edit leave type' : 'Create leave type'}</Text>
                            <Text style={styles.headerSub}>Admin · Leave types</Text>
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
                    <View style={styles.noticeBanner}>
                        <Text style={styles.noticeText}>
                            Changes apply from the effective date. Approved requests are not recalculated.
                        </Text>
                    </View>

                    {/* 3. SECTION: BASICS */}
                    <Text style={styles.sectionHeading}>BASICS</Text>

                    {/* Name & Code Row */}
                    <View style={styles.row2}>
                        <View style={styles.colFlex2}>
                            <Text style={styles.inputLabel}>NAME *</Text>
                            <TextInput
                                style={styles.textInput}
                                value={name}
                                onChangeText={setName}
                                placeholder="Earned Leave"
                                placeholderTextColor="#94a3b8"
                            />
                        </View>
                        <View style={styles.colFlex1}>
                            <Text style={styles.inputLabel}>CODE *</Text>
                            <TextInput
                                style={styles.textInput}
                                value={code}
                                onChangeText={setCode}
                                placeholder="EL"
                                placeholderTextColor="#94a3b8"
                                autoCapitalize="characters"
                            />
                        </View>
                    </View>

                    {/* Entitlement & Accrual Row */}
                    <View style={[styles.row2, { marginTop: 12 }]}>
                        <View style={styles.colFlex1}>
                            <Text style={styles.inputLabel}>ENTITLEMENT *</Text>
                            <View style={styles.inputWithSuffix}>
                                <TextInput
                                    style={styles.innerNumberInput}
                                    value={entitlement}
                                    onChangeText={setEntitlement}
                                    keyboardType="numeric"
                                    placeholder="15"
                                    onFocus={() => scrollToInput(120)}
                                />
                                <Text style={styles.suffixText}>days / yr</Text>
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
                    <Text style={[styles.sectionHeading, { marginTop: 20 }]}>RULES</Text>
                    <View style={styles.rulesCard}>
                        {/* Rule 1: Paid */}
                        <View style={styles.ruleRow}>
                            <Text style={styles.ruleLabel}>Paid</Text>
                            <Switch
                                value={isPaid}
                                onValueChange={setIsPaid}
                                trackColor={{ false: '#e2e8f0', true: '#10b981' }}
                                thumbColor="#ffffff"
                            />
                        </View>

                        {/* Rule 2: Half-day allowed */}
                        <View style={[styles.ruleRow, styles.ruleRowBorder]}>
                            <Text style={styles.ruleLabel}>Half-day allowed</Text>
                            <Switch
                                value={halfDayAllowed}
                                onValueChange={setHalfDayAllowed}
                                trackColor={{ false: '#e2e8f0', true: '#10b981' }}
                                thumbColor="#ffffff"
                            />
                        </View>

                        {/* Rule 3: Carry forward */}
                        <View style={[styles.ruleRow, styles.ruleRowBorder]}>
                            <View>
                                <Text style={styles.ruleLabel}>Carry forward</Text>
                                <Text style={styles.ruleSubtext}>Cap {carryForwardCap} days</Text>
                            </View>
                            <Switch
                                value={carryForward}
                                onValueChange={setCarryForward}
                                trackColor={{ false: '#e2e8f0', true: '#10b981' }}
                                thumbColor="#ffffff"
                            />
                        </View>

                        {/* Rule 4: Sandwich rule */}
                        <View style={[styles.ruleRow, styles.ruleRowBorder]}>
                            <Text style={styles.ruleLabel}>Sandwich rule</Text>
                            <Switch
                                value={sandwichRule}
                                onValueChange={setSandwichRule}
                                trackColor={{ false: '#e2e8f0', true: '#10b981' }}
                                thumbColor="#ffffff"
                            />
                        </View>

                        {/* Rule 5: Document required */}
                        <View style={[styles.ruleRow, styles.ruleRowBorder]}>
                            <Text style={styles.ruleLabel}>Document required</Text>
                            <Switch
                                value={documentRequired}
                                onValueChange={setDocumentRequired}
                                trackColor={{ false: '#e2e8f0', true: '#10b981' }}
                                thumbColor="#ffffff"
                            />
                        </View>
                    </View>

                    {/* 5. NUMERIC LIMITS ROW: NOTICE, MAX/REQ, BACKDATE */}
                    <View style={styles.limitsRow}>
                        {/* Notice */}
                        <View style={styles.limitCol}>
                            <Text style={styles.limitLabel}>NOTICE</Text>
                            <View style={styles.inputWithSuffix}>
                                <TextInput
                                    style={styles.innerNumberInput}
                                    value={noticeDays}
                                    onChangeText={setNoticeDays}
                                    keyboardType="numeric"
                                    onFocus={() => scrollToInput(360)}
                                />
                                <Text style={styles.suffixText}>days</Text>
                            </View>
                        </View>

                        {/* Max / Req */}
                        <View style={styles.limitCol}>
                            <Text style={styles.limitLabel}>MAX / REQ</Text>
                            <View style={styles.inputWithSuffix}>
                                <TextInput
                                    style={styles.innerNumberInput}
                                    value={maxPerReq}
                                    onChangeText={setMaxPerReq}
                                    keyboardType="numeric"
                                    placeholder="—"
                                    placeholderTextColor="#94a3b8"
                                    onFocus={() => scrollToInput(360)}
                                />
                                <Text style={styles.suffixText}>days</Text>
                            </View>
                        </View>

                        {/* Backdate */}
                        <View style={styles.limitCol}>
                            <Text style={styles.limitLabel}>BACKDATE</Text>
                            <View style={styles.inputWithSuffix}>
                                <TextInput
                                    style={styles.innerNumberInput}
                                    value={backdateDays}
                                    onChangeText={setBackdateDays}
                                    keyboardType="numeric"
                                    onFocus={() => scrollToInput(360)}
                                />
                                <Text style={styles.suffixText}>days</Text>
                            </View>
                        </View>
                    </View>

                    {/* 6. APPROVAL WORKFLOW */}
                    <Text style={[styles.sectionHeading, { marginTop: 18 }]}>APPROVAL WORKFLOW *</Text>
                    <TouchableOpacity
                        style={styles.dropdownBoxFull}
                        onPress={() => setIsWorkflowModalVisible(true)}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.dropdownValTextFull}>{approvalWorkflow}</Text>
                        <Text style={styles.dropdownArrow}>▼</Text>
                    </TouchableOpacity>

                    {/* 7. EFFECTIVE FROM */}
                    <View style={{ marginTop: 18 }}>
                        <DatePickerField
                            label="EFFECTIVE FROM"
                            value={effectiveFrom}
                            onChange={setEffectiveFrom}
                            required={true}
                        />
                    </View>

                    {/* 7.5. DANGER ZONE: Delete Leave Type */}
                    {isEditMode && (
                        <View style={styles.dangerSection}>
                            <Text style={styles.dangerHeading}>DANGER ZONE</Text>
                            <TouchableOpacity
                                style={[styles.dangerCard, deleting && { opacity: 0.6 }]}
                                onPress={handleDelete}
                                disabled={deleting}
                                activeOpacity={0.8}
                            >
                                <View style={styles.dangerTextContainer}>
                                    <Text style={styles.dangerTitle}>Delete this leave type</Text>
                                    <Text style={styles.dangerSub}>
                                        Permanently remove {name || 'this leave type'} ({code}) and all its allocated quotas.
                                    </Text>
                                </View>
                                {deleting ? (
                                    <ActivityIndicator size="small" color="#ef4444" />
                                ) : (
                                    <View style={styles.deleteBadge}>
                                        <Text style={styles.deleteBadgeText}>Delete</Text>
                                    </View>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* 8. BOTTOM ACTION BUTTONS: Cancel & Save */}
                    <View style={styles.bottomButtonsRow}>
                        <TouchableOpacity
                            style={styles.cancelButton}
                            onPress={() => navigation?.goBack()}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.cancelButtonText}>Cancel</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.saveButton, saving && { opacity: 0.7 }]}
                            onPress={handleSave}
                            disabled={saving}
                            activeOpacity={0.8}
                        >
                            {saving ? (
                                <ActivityIndicator color="#ffffff" />
                            ) : (
                                <Text style={styles.saveButtonText}>{isEditMode ? 'Save changes' : 'Create leave type'}</Text>
                            )}
                        </TouchableOpacity>
                    </View>

                    <View style={{ height: 30 }} />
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

            {/* WORKFLOW MODAL */}
            <Modal
                visible={isWorkflowModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsWorkflowModalVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalBackdrop}
                    activeOpacity={1}
                    onPress={() => setIsWorkflowModalVisible(false)}
                >
                    <View style={styles.pickerModalCard}>
                        <Text style={styles.modalHeading}>Select Approval Workflow</Text>
                        {[
                            'RM only',
                            'RM; HR if more than 5 days',
                            'Reporting Manager and HR Admin',
                            'Auto-approved (No review)',
                        ].map((wf) => (
                            <TouchableOpacity
                                key={wf}
                                style={[styles.pickerRow, approvalWorkflow === wf && styles.pickerRowActive]}
                                onPress={() => {
                                    setApprovalWorkflow(wf);
                                    setIsWorkflowModalVisible(false);
                                }}
                            >
                                <Text style={[styles.pickerText, approvalWorkflow === wf && styles.pickerTextActive]}>
                                    {wf}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 24,
    },

    // 1. Header
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    backButton: {
        width: 34,
        height: 34,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 6,
    },
    headerTitleBox: {
        flex: 1,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: '#0f172a',
        letterSpacing: -0.4,
    },
    headerSub: {
        fontSize: 12,
        fontWeight: '500',
        color: '#64748b',
        marginTop: 1,
    },

    // 2. Notice Callout Banner
    noticeBanner: {
        backgroundColor: '#f0f9ff',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#bae6fd',
        marginBottom: 16,
    },
    noticeText: {
        fontSize: 12,
        color: '#0369a1',
        lineHeight: 17,
        fontWeight: '500',
    },

    // Section headings
    sectionHeading: {
        fontSize: 11,
        fontWeight: '700',
        color: '#64748b',
        letterSpacing: 0.5,
        marginBottom: 8,
    },

    // Basics Inputs
    row2: {
        flexDirection: 'row',
        gap: 10,
    },
    colFlex2: {
        flex: 2,
    },
    colFlex1: {
        flex: 1,
    },
    inputLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#64748b',
        marginBottom: 6,
    },
    textInput: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        fontSize: 13.5,
        fontWeight: '600',
        color: '#0f172a',
    },
    inputWithSuffix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 7,
    },
    innerNumberInput: {
        flex: 1,
        fontSize: 13.5,
        fontWeight: '700',
        color: '#0f172a',
        padding: 0,
    },
    suffixText: {
        fontSize: 11,
        fontWeight: '500',
        color: '#64748b',
    },
    dropdownBox: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
    },
    dropdownValText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#0f172a',
    },
    dropdownArrow: {
        fontSize: 8,
        color: '#64748b',
    },

    // 4. Rules Card
    rulesCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        paddingHorizontal: 14,
        marginBottom: 16,
    },
    ruleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 11,
    },
    ruleRowBorder: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#f1f5f9',
    },
    ruleLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: '#0f172a',
    },
    ruleSubtext: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },

    // 5. Numeric Limits Row
    limitsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 4,
    },
    limitCol: {
        flex: 1,
    },
    limitLabel: {
        fontSize: 10,
        fontWeight: '700',
        color: '#64748b',
        marginBottom: 6,
    },

    // 6. Approval Workflow
    dropdownBoxFull: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 11,
    },
    dropdownValTextFull: {
        fontSize: 13,
        fontWeight: '600',
        color: '#0f172a',
    },

    // 7. Effective From
    effectiveInput: {
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 13,
        fontWeight: '600',
        color: '#0f172a',
    },

    // 8. Bottom Action Buttons
    bottomButtonsRow: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 24,
    },
    cancelButton: {
        flex: 1,
        backgroundColor: '#ffffff',
        borderWidth: 1.5,
        borderColor: '#0284c7',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelButtonText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#0284c7',
    },
    saveButton: {
        flex: 1.4,
        backgroundColor: '#0284c7',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    saveButtonText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#ffffff',
    },

    // Delete & Danger Zone
    headerDeleteButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#fee2e2',
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 8,
    },
    dangerSection: {
        marginTop: 24,
        marginBottom: 4,
    },
    dangerHeading: {
        fontSize: 11,
        fontWeight: '700',
        color: '#dc2626',
        letterSpacing: 0.5,
        marginBottom: 8,
    },
    dangerCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1.5,
        borderColor: '#fca5a5',
    },
    dangerTextContainer: {
        flex: 1,
        marginRight: 12,
    },
    dangerTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#dc2626',
    },
    dangerSub: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
    },
    deleteBadge: {
        backgroundColor: '#fee2e2',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    deleteBadgeText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#dc2626',
    },

    // Picker Modals
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    pickerModalCard: {
        width: '100%',
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
    },
    modalHeading: {
        fontSize: 15,
        fontWeight: '800',
        color: '#09090b',
        marginBottom: 12,
    },
    pickerRow: {
        paddingVertical: 11,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    pickerRowActive: {
        backgroundColor: '#f1f5f9',
    },
    pickerText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#334155',
    },
    pickerTextActive: {
        color: '#0284c7',
        fontWeight: '700',
    },
});
