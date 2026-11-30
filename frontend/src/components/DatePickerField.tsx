// frontend/src/components/DatePickerField.tsx
import React, { useState, useMemo } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    Modal,
    ScrollView,
} from 'react-native';

export interface DatePickerFieldProps {
    label?: string;
    value?: string; // YYYY-MM-DD
    onChange: (dateStr: string) => void;
    placeholder?: string;
    minDate?: string;
    maxDate?: string;
    required?: boolean;
    disabled?: boolean;
    containerStyle?: any;
    inputStyle?: any;
    error?: string;
}

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

const DAYS_HEADER = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export default function DatePickerField({
    label,
    value = '',
    onChange,
    placeholder = 'Select date (YYYY-MM-DD)',
    minDate,
    maxDate,
    required = false,
    disabled = false,
    containerStyle,
    inputStyle,
    error,
}: DatePickerFieldProps) {
    const [modalVisible, setModalVisible] = useState(false);

    // Initial date calculation for calendar view
    const initialDate = useMemo(() => {
        if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
            const [y, m, d] = value.split('-').map(Number);
            return new Date(y, m - 1, d);
        }
        return new Date();
    }, [value]);

    const [currentYear, setCurrentYear] = useState<number>(initialDate.getFullYear());
    const [currentMonth, setCurrentMonth] = useState<number>(initialDate.getMonth());
    const [yearPickerVisible, setYearPickerVisible] = useState<boolean>(false);

    // Sync state when modal opens
    const handleOpenModal = () => {
        if (disabled) return;
        const base = (value && /^\d{4}-\d{2}-\d{2}$/.test(value))
            ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
            : new Date();
        setCurrentYear(base.getFullYear());
        setCurrentMonth(base.getMonth());
        setYearPickerVisible(false);
        setModalVisible(true);
    };

    const canPrevMonth = useMemo(() => {
        if (!minDate) return true;
        const [minY, minM] = minDate.split('-').map(Number);
        if (currentYear < minY) return false;
        if (currentYear === minY && currentMonth <= minM - 1) return false;
        return true;
    }, [currentYear, currentMonth, minDate]);

    const handlePrevMonth = () => {
        if (!canPrevMonth) return;
        if (currentMonth === 0) {
            setCurrentYear(y => y - 1);
            setCurrentMonth(11);
        } else {
            setCurrentMonth(m => m - 1);
        }
    };

    const handleNextMonth = () => {
        if (currentMonth === 11) {
            setCurrentYear(y => y + 1);
            setCurrentMonth(0);
        } else {
            setCurrentMonth(m => m + 1);
        }
    };

    // Calculate calendar grid (42 cells: 6 rows of 7 days)
    const calendarGrid = useMemo(() => {
        const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay(); // 0 = Sunday
        const totalDaysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

        const grid: Array<{ day: number | null; dateStr: string | null; isSelectable: boolean }> = [];

        // Leading blanks
        for (let i = 0; i < firstDayOfWeek; i++) {
            grid.push({ day: null, dateStr: null, isSelectable: false });
        }

        // Month days
        for (let d = 1; d <= totalDaysInMonth; d++) {
            const mStr = String(currentMonth + 1).padStart(2, '0');
            const dStr = String(d).padStart(2, '0');
            const dateStr = `${currentYear}-${mStr}-${dStr}`;

            let isSelectable = true;
            if (minDate && dateStr < minDate) isSelectable = false;
            if (maxDate && dateStr > maxDate) isSelectable = false;

            grid.push({ day: d, dateStr, isSelectable });
        }

        return grid;
    }, [currentYear, currentMonth, minDate, maxDate]);

    // Fast Year selection range (1950 to 2035)
    const availableYears = useMemo(() => {
        const years: number[] = [];
        for (let y = 2035; y >= 1950; y--) {
            years.push(y);
        }
        return years;
    }, []);

    const handleSelectDate = (dateStr: string) => {
        onChange(dateStr);
        setModalVisible(false);
    };

    const handleSetToday = () => {
        const today = new Date();
        const y = today.getFullYear();
        const m = String(today.getMonth() + 1).padStart(2, '0');
        const d = String(today.getDate()).padStart(2, '0');
        const dateStr = `${y}-${m}-${d}`;

        if ((!minDate || dateStr >= minDate) && (!maxDate || dateStr <= maxDate)) {
            onChange(dateStr);
            setModalVisible(false);
        } else {
            setCurrentYear(y);
            setCurrentMonth(today.getMonth());
        }
    };

    const handleClear = () => {
        onChange('');
        setModalVisible(false);
    };

    const todayStr = useMemo(() => {
        const t = new Date();
        const y = t.getFullYear();
        const m = String(t.getMonth() + 1).padStart(2, '0');
        const d = String(t.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }, []);

    return (
        <View style={[styles.container, containerStyle]}>
            {label ? (
                <Text style={styles.label}>
                    {label} {required ? <Text style={styles.requiredStar}>*</Text> : null}
                </Text>
            ) : null}

            {/* Input Trigger Box */}
            <TouchableOpacity
                style={[
                    styles.triggerBox,
                    disabled && styles.triggerBoxDisabled,
                    error ? styles.triggerBoxError : null,
                    inputStyle,
                ]}
                onPress={handleOpenModal}
                activeOpacity={0.7}
                disabled={disabled}
            >
                <View style={styles.triggerLeft}>
                    <Text style={styles.calendarIcon}>📅</Text>
                    <Text style={[styles.triggerText, !value && styles.triggerPlaceholder]}>
                        {value || placeholder}
                    </Text>
                </View>
                <Text style={styles.triggerChevron}>▼</Text>
            </TouchableOpacity>

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            {/* Calendar Modal Picker */}
            <Modal
                visible={modalVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setModalVisible(false)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setModalVisible(false)}
                >
                    <TouchableOpacity
                        style={styles.modalCard}
                        activeOpacity={1}
                        onPress={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <View style={styles.cardHeader}>
                            <View>
                                <Text style={styles.cardTitle}>{label || 'Select Date'}</Text>
                                <Text style={styles.cardSubtitle}>
                                    {value ? `Selected: ${value}` : 'Tap a day to select'}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.closeBtn}
                                onPress={() => setModalVisible(false)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                                <Text style={styles.closeBtnText}>✕</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Month / Year Navigator Bar */}
                        <View style={styles.navBar}>
                            <TouchableOpacity
                                style={[styles.navArrowBtn, !canPrevMonth && { opacity: 0.25 }]}
                                onPress={handlePrevMonth}
                                disabled={!canPrevMonth}
                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            >
                                <Text style={styles.navArrowText}>‹</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.monthYearTitleBtn}
                                onPress={() => setYearPickerVisible(prev => !prev)}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.monthYearTitle}>
                                    {MONTH_NAMES[currentMonth]} {currentYear}
                                </Text>
                                <Text style={styles.yearToggleArrow}>
                                    {yearPickerVisible ? ' ▲' : ' ▼'}
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.navArrowBtn}
                                onPress={handleNextMonth}
                                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            >
                                <Text style={styles.navArrowText}>›</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Year Selector Dropdown Grid (When Year title tapped) */}
                        {yearPickerVisible ? (
                            <View style={styles.yearPickerContainer}>
                                <Text style={styles.yearPickerHeading}>Select Year</Text>
                                <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={true}>
                                    <View style={styles.yearGrid}>
                                        {availableYears.map(yr => {
                                            const isSelectedYear = yr === currentYear;
                                            return (
                                                <TouchableOpacity
                                                    key={yr}
                                                    style={[styles.yearChip, isSelectedYear && styles.yearChipSelected]}
                                                    onPress={() => {
                                                        setCurrentYear(yr);
                                                        setYearPickerVisible(false);
                                                    }}
                                                >
                                                    <Text style={[styles.yearChipText, isSelectedYear && styles.yearChipTextSelected]}>
                                                        {yr}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </ScrollView>
                            </View>
                        ) : (
                            <>
                                {/* Days of Week Header */}
                                <View style={styles.daysHeaderRow}>
                                    {DAYS_HEADER.map((d, index) => (
                                        <View key={index} style={styles.dayHeaderCell}>
                                            <Text
                                                style={[
                                                    styles.dayHeaderText,
                                                    (index === 0 || index === 6) && styles.dayHeaderTextWeekend,
                                                ]}
                                            >
                                                {d}
                                            </Text>
                                        </View>
                                    ))}
                                </View>

                                {/* Day Grid */}
                                <View style={styles.daysGrid}>
                                    {calendarGrid.map((cell, idx) => {
                                        if (cell.day === null || !cell.dateStr) {
                                            return <View key={idx} style={styles.emptyDayCell} />;
                                        }

                                        const isSelected = value === cell.dateStr;
                                        const isToday = todayStr === cell.dateStr;
                                        const isDisabled = !cell.isSelectable;

                                        return (
                                            <TouchableOpacity
                                                key={idx}
                                                style={[
                                                    styles.dayCell,
                                                    isSelected && styles.dayCellSelected,
                                                    isToday && !isSelected && styles.dayCellToday,
                                                    isDisabled && styles.dayCellDisabled,
                                                ]}
                                                onPress={() => !isDisabled && handleSelectDate(cell.dateStr!)}
                                                disabled={isDisabled}
                                                activeOpacity={0.6}
                                            >
                                                <Text
                                                    style={[
                                                        styles.dayCellText,
                                                        isSelected && styles.dayCellTextSelected,
                                                        isToday && !isSelected && styles.dayCellTextToday,
                                                        isDisabled && styles.dayCellTextDisabled,
                                                    ]}
                                                >
                                                    {cell.day}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </>
                        )}

                        {/* Bottom Action Footer */}
                        <View style={styles.modalFooter}>
                            <TouchableOpacity
                                style={styles.footerBtnOutline}
                                onPress={handleSetToday}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.footerBtnOutlineText}>Today</Text>
                            </TouchableOpacity>

                            {!required && value ? (
                                <TouchableOpacity
                                    style={styles.footerBtnOutline}
                                    onPress={handleClear}
                                    activeOpacity={0.7}
                                >
                                    <Text style={[styles.footerBtnOutlineText, { color: '#dc2626' }]}>Clear</Text>
                                </TouchableOpacity>
                            ) : null}

                            <TouchableOpacity
                                style={styles.footerBtnDone}
                                onPress={() => setModalVisible(false)}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.footerBtnDoneText}>Done</Text>
                            </TouchableOpacity>
                        </View>
                    </TouchableOpacity>
                </TouchableOpacity>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginBottom: 12,
    },
    label: {
        fontSize: 11,
        fontWeight: '700',
        color: '#475569',
        letterSpacing: 0.5,
        marginBottom: 5,
        textTransform: 'uppercase',
    },
    requiredStar: {
        color: '#dc2626',
    },
    triggerBox: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        minHeight: 44,
    },
    triggerBoxDisabled: {
        backgroundColor: '#f1f5f9',
        opacity: 0.6,
    },
    triggerBoxError: {
        borderColor: '#ef4444',
    },
    triggerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    calendarIcon: {
        fontSize: 14,
    },
    triggerText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#09090b',
    },
    triggerPlaceholder: {
        color: '#94a3b8',
        fontWeight: '400',
    },
    triggerChevron: {
        fontSize: 9,
        color: '#64748b',
        marginLeft: 6,
    },
    errorText: {
        fontSize: 11,
        color: '#ef4444',
        marginTop: 4,
    },

    // Modal
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(9, 9, 11, 0.45)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
    },
    modalCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        width: '100%',
        maxWidth: 340,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
        marginBottom: 10,
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#09090b',
    },
    cardSubtitle: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 1,
    },
    closeBtn: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    closeBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#64748b',
    },

    // Month Navigation Bar
    navBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 4,
        marginBottom: 8,
    },
    navArrowBtn: {
        width: 32,
        height: 32,
        borderRadius: 8,
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    navArrowText: {
        fontSize: 18,
        fontWeight: '700',
        color: '#09090b',
        lineHeight: 20,
    },
    monthYearTitleBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 4,
        paddingHorizontal: 8,
        borderRadius: 6,
        backgroundColor: '#f8fafc',
    },
    monthYearTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#09090b',
    },
    yearToggleArrow: {
        fontSize: 9,
        color: '#64748b',
    },

    // Days Header Row
    daysHeaderRow: {
        flexDirection: 'row',
        marginBottom: 6,
    },
    dayHeaderCell: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 2,
    },
    dayHeaderText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#64748b',
    },
    dayHeaderTextWeekend: {
        color: '#94a3b8',
    },

    // Day Grid
    daysGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    emptyDayCell: {
        width: '14.28%',
        height: 36,
    },
    dayCell: {
        width: '14.28%',
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 8,
        marginVertical: 1,
    },
    dayCellSelected: {
        backgroundColor: '#09090b',
    },
    dayCellToday: {
        borderWidth: 1.5,
        borderColor: '#09090b',
        backgroundColor: '#f4f4f5',
    },
    dayCellDisabled: {
        opacity: 0.25,
    },
    dayCellText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#09090b',
    },
    dayCellTextSelected: {
        color: '#ffffff',
        fontWeight: '800',
    },
    dayCellTextToday: {
        color: '#09090b',
        fontWeight: '800',
    },
    dayCellTextDisabled: {
        color: '#94a3b8',
    },

    // Year Picker Grid
    yearPickerContainer: {
        paddingVertical: 6,
    },
    yearPickerHeading: {
        fontSize: 12,
        fontWeight: '700',
        color: '#64748b',
        marginBottom: 8,
        textAlign: 'center',
    },
    yearGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        justifyContent: 'center',
    },
    yearChip: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 8,
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        minWidth: 64,
        alignItems: 'center',
    },
    yearChipSelected: {
        backgroundColor: '#09090b',
        borderColor: '#09090b',
    },
    yearChipText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#334155',
    },
    yearChipTextSelected: {
        color: '#ffffff',
        fontWeight: '800',
    },

    // Footer
    modalFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 8,
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9',
    },
    footerBtnOutline: {
        paddingVertical: 7,
        paddingHorizontal: 14,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        backgroundColor: '#ffffff',
    },
    footerBtnOutlineText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#334155',
    },
    footerBtnDone: {
        paddingVertical: 7,
        paddingHorizontal: 16,
        borderRadius: 8,
        backgroundColor: '#09090b',
    },
    footerBtnDoneText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#ffffff',
    },
});
