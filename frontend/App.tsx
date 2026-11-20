import React from 'react';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';

import LoginScreen from './src/screens/LoginScreen';
import EmployeeDashboard from './src/screens/EmployeeDashboard';
import ManagerDashboard from './src/screens/ManagerDashboard';
import AdminDashboard from './src/screens/AdminDashboard';
import TeamLeaveCalendarScreen from './src/screens/TeamLeaveCalendarScreen';
import CompanyCalendarScreen from './src/screens/CompanyCalendarScreen';
import LeaveDetailScreen from './src/screens/LeaveDetailScreen';
import KanbanBoardScreen from './src/screens/KanbanBoardScreen';
import TaskDetailScreen from './src/screens/TaskDetailScreen';
import MainTabsScreen from './src/screens/MainTabsScreen';
import TimesheetScreen from './src/screens/TimesheetScreen';
import TeamMonitoringScreen from './src/screens/TeamMonitoringScreen';
import PortfolioScreen from './src/screens/PortfolioScreen';
import ProjectDetailScreen from './src/screens/ProjectDetailScreen';
import ManageCalendarEventsScreen from './src/screens/ManageCalendarEventsScreen';
import NotificationCenterScreen from './src/screens/NotificationCenterScreen';
import AdminHubScreen from './src/screens/AdminHubScreen';
import CreateUserAccountScreen from './src/screens/CreateUserAccountScreen';
import LeaveTypeManagementScreen from './src/screens/LeaveTypeManagementScreen';
import EditLeaveTypeScreen from './src/screens/EditLeaveTypeScreen';
import EditLeaveRequestScreen from './src/screens/EditLeaveRequestScreen';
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
    return (
        <NavigationContainer theme={appTheme}>
            <StatusBar style="dark" />
            <Stack.Navigator
                initialRouteName="Login"
                screenOptions={{
                    headerShown: false,
                    animation: 'slide_from_right',
                }}
            >
                <Stack.Screen name="Login" component={LoginScreen} options={{ animation: 'fade' }} />
                <Stack.Screen name="MainTabs" component={MainTabsScreen} options={{ animation: 'fade' }} />
                <Stack.Screen name="EmployeeDashboard" component={EmployeeDashboard} />
                <Stack.Screen name="ManagerDashboard" component={ManagerDashboard} />
                <Stack.Screen name="AdminDashboard" component={AdminDashboard} />
                <Stack.Screen name="TeamLeaveCalendar" component={TeamLeaveCalendarScreen} />
                <Stack.Screen name="CompanyCalendar" component={CompanyCalendarScreen} />
                <Stack.Screen
                    name="LeaveDetail"
                    component={LeaveDetailScreen}
                    options={{ animation: 'slide_from_right' }}
                />
                <Stack.Screen
                    name="KanbanBoard"
                    component={KanbanBoardScreen}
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
            </Stack.Navigator>
        </NavigationContainer>
    );
}
