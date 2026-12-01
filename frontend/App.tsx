import './global.css';
import React, { useEffect } from 'react';
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { registerForPushNotificationsAsync } from './src/utils/notifications';

export const navigationRef = createNavigationContainerRef<any>();

import {
    LoginScreen,
    DevSuperAdminScreen,
    EmployeeDashboard,
    ManagerDashboard,
    AdminDashboard,
    ApplyLeaveScreen,
    TeamLeaveCalendarScreen,
    CompanyCalendarScreen,
    LeaveDetailScreen,
    LeavePolicyScreen,
    KanbanBoardScreen,
    CreateTaskScreen,
    TaskDetailScreen,
    MainTabsScreen,
    TimesheetScreen,
    TeamMonitoringScreen,
    PortfolioScreen,
    ProjectDetailScreen,
    GanttChartScreen,
    ManageCalendarEventsScreen,
    NotificationCenterScreen,
    AdminHubScreen,
    CreateUserAccountScreen,
    LeaveTypeManagementScreen,
    EditLeaveTypeScreen,
    EditLeaveRequestScreen,
    AttendanceCheckInScreen,
    AttendanceDetailScreen,
    AttendanceDashboardScreen,
    SettingsScreen,
    AttendanceSettingsScreen,
    TaskWorkflowSettingsScreen,
    LeaveSettingsScreen,
    WorkSettingsScreen,
    AuditLogScreen,
    AuditSettingsScreen,
    NotificationSettingsScreen,
} from './src/screens';
const Stack = createNativeStackNavigator();

const appTheme = {
    ...DefaultTheme,
    colors: {
        ...DefaultTheme.colors,
        primary: '#09090b',
        background: '#ffffff',
        card: '#ffffff',
        text: '#09090b',
        border: '#e4e4e7',
        notification: '#09090b',
    },
};

export default function App() {
    useEffect(() => {
        // 1. Auto-register push notification token if user is already authenticated
        AsyncStorage.getItem('token').then((token) => {
            if (token) {
                registerForPushNotificationsAsync();
            }
        });

        // 2. Deep link handler when user taps a notification from the OS notification tray
        const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
            const data = response?.notification?.request?.content?.data as Record<string, any> | undefined;
            if (data?.targetScreen && navigationRef.isReady()) {
                try {
                    const screen = String(data.targetScreen);
                    navigationRef.navigate(screen as any, (data.targetParams as any) || {});
                } catch (navErr) {
                    console.warn('Notification navigation error:', navErr);
                }
            }
        });

        return () => {
            responseSubscription.remove();
        };
    }, []);

    return (
        <NavigationContainer ref={navigationRef} theme={appTheme}>
            <StatusBar style="dark" />
            <Stack.Navigator
                initialRouteName="Login"
                screenOptions={{
                    headerShown: false,
                    animation: 'slide_from_right',
                }}
            >
                <Stack.Screen name="Login" component={LoginScreen} options={{ animation: 'fade' }} />
                <Stack.Screen name="DevSuperAdmin" component={DevSuperAdminScreen} options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="MainTabs" component={MainTabsScreen} options={{ animation: 'fade' }} />
                <Stack.Screen name="EmployeeDashboard" component={EmployeeDashboard} />
                <Stack.Screen name="ManagerDashboard" component={ManagerDashboard} />
                <Stack.Screen name="AdminDashboard" component={AdminDashboard} />
                <Stack.Screen name="TeamLeaveCalendar" component={TeamLeaveCalendarScreen} />
                <Stack.Screen name="CompanyCalendar" component={CompanyCalendarScreen} />
                <Stack.Screen
                    name="ApplyLeave"
                    component={ApplyLeaveScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="LeaveDetail"
                    component={LeaveDetailScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="LeavePolicy"
                    component={LeavePolicyScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="KanbanBoard"
                    component={KanbanBoardScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="CreateTask"
                    component={CreateTaskScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="TaskDetail"
                    component={TaskDetailScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="Timesheet"
                    component={TimesheetScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="TeamMonitoring"
                    component={TeamMonitoringScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="Portfolio"
                    component={PortfolioScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="ProjectDetail"
                    component={ProjectDetailScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="GanttChart"
                    component={GanttChartScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="LeaveTypeManagement"
                    component={LeaveTypeManagementScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="EditLeaveType"
                    component={EditLeaveTypeScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="EditLeaveTypeScreen"
                    component={EditLeaveTypeScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="ManageCalendarEvents"
                    component={ManageCalendarEventsScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="NotificationCenter"
                    component={NotificationCenterScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="AdminHub"
                    component={AdminHubScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="CreateUserAccount"
                    component={CreateUserAccountScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="EditLeaveRequest"
                    component={EditLeaveRequestScreen}
                />
                <Stack.Screen
                    name="AttendanceCheckIn"
                    component={AttendanceCheckInScreen}
                    options={{ animation: 'slide_from_bottom' }}
                />
                <Stack.Screen
                    name="AttendanceDetail"
                    component={AttendanceDetailScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="AttendanceDashboard"
                    component={AttendanceDashboardScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="Settings"
                    component={SettingsScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="AttendanceSettings"
                    component={AttendanceSettingsScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="TaskWorkflowSettings"
                    component={TaskWorkflowSettingsScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="LeaveSettings"
                    component={LeaveSettingsScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="WorkSettings"
                    component={WorkSettingsScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="AuditLog"
                    component={AuditLogScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="AuditSettings"
                    component={AuditSettingsScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="NotificationSettings"
                    component={NotificationSettingsScreen}
                    options={{ animation: 'slide_from_right' }}
                />
            </Stack.Navigator>
        </NavigationContainer>
    );
}
