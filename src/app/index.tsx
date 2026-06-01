import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Spacing } from '../constants/theme';
import { useTheme } from '../hooks/use-theme';
import {
  AuthUser,
  createProduct,
  createUser,
  deleteProduct,
  deleteUser,
  getApiErrorMessage,
  getCurrentUser,
  listProducts,
  listUsers,
  loginUser,
  ProductRecord,
  updateProduct,
  updateUser,
  UserRecord
} from '../lib/api';

type Section = 'login' | 'home' | 'records' | 'profile';

type SessionState = {
  token: string;
  user: AuthUser;
};

type NoticeState = {
  type: 'success' | 'error' | 'info';
  message: string;
};

type RecordFormState = {
  name: string;
  description: string;
  price: string;
  stock: string;
  isActive: boolean;
};

type UserFormState = {
  username: string;
  email: string;
  password: string;
  role: 'user' | 'admin';
  isActive: boolean;
};

type AuthFormState = {
  username: string;
  email: string;
  password: string;
  role: 'user' | 'admin';
};

type Palette = {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentStrong: string;
  danger: string;
  success: string;
};

const appTabs: Section[] = ['home', 'records', 'profile'];

const initialRecordForm: RecordFormState = {
  name: '',
  description: '',
  price: '',
  stock: '0',
  isActive: true,
};

const initialAuthForm: AuthFormState = {
  username: '',
  email: '',
  password: '',
  role: 'user',
};

const initialUserForm: UserFormState = {
  username: '',
  email: '',
  password: '',
  role: 'user',
  isActive: true,
};

function formatCurrency(value: unknown) {
  const numeric = typeof value === 'number' ? value : Number(value ?? 0);
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(numeric) ? numeric : 0);
}

export default function Index() {
  const systemTheme = useTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const [section, setSection] = useState<Section>('login');
  const [session, setSession] = useState<SessionState | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [authForm, setAuthForm] = useState<AuthFormState>(initialAuthForm);
  const [recordForm, setRecordForm] = useState<RecordFormState>(initialRecordForm);
  const [userForm, setUserForm] = useState<UserFormState>(initialUserForm);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [textScale, setTextScale] = useState(1);
  const [reduceMotion, setReduceMotion] = useState(false);

  const palette = useMemo<Palette>(() => {
    if (highContrast) {
      return {
        background: '#08111f',
        surface: '#122033',
        surfaceAlt: '#1b2d48',
        border: 'rgba(255,255,255,0.18)',
        text: '#ffffff',
        muted: '#d0d8e3',
        accent: '#7dd3fc',
        accentStrong: '#f59e0b',
        danger: '#fb7185',
        success: '#34d399',
      };
    }

    return {
      background: systemTheme.background,
      surface: systemTheme.backgroundElement,
      surfaceAlt: systemTheme.backgroundSelected,
      border: systemTheme.backgroundSelected,
      text: systemTheme.text,
      muted: systemTheme.textSecondary,
      accent: '#0f766e',
      accentStrong: '#ea580c',
      danger: '#dc2626',
      success: '#15803d',
    };
  }, [highContrast, systemTheme]);

  const styles = useMemo(
    () => createStyles(palette, isWide, textScale, reduceMotion),
    [isWide, palette, reduceMotion, textScale],
  );

  const activeUser = currentUser ?? session?.user ?? null;
  const activeRole = (activeUser?.role ?? session?.user?.role ?? 'user').toString().toLowerCase();
  const canManageUsers = activeRole === 'admin';
  const totalProducts = products.length;
  const activeProducts = products.filter((item) => item.is_active !== false).length;
  const totalUsers = users.length;

  useEffect(() => {
    if (!session?.token) {
      setCurrentUser(null);
      setProducts([]);
      setUsers([]);
      return;
    }

    const token = session.token;
    const sessionUser = session?.user ?? null;
    const sessionRole = (sessionUser?.role ?? '').toString().toLowerCase();

    let cancelled = false;

    async function syncSession() {
      try {
        setLoadingSession(true);
        const [userResponse, productsResponse] = await Promise.all([
          getCurrentUser(token),
          listProducts(token),
        ]);

        if (cancelled) {
          return;
        }

        const resolvedUser = userResponse.user ?? sessionUser;
        if (resolvedUser) {
          setCurrentUser(resolvedUser);
        }

        setProducts(productsResponse.items ?? []);
        setSection('home');

        if ((resolvedUser?.role ?? sessionRole).toLowerCase() === 'admin') {
          const usersResponse = await listUsers(token);
          if (!cancelled) {
            setUsers(usersResponse.items ?? []);
          }
        } else {
          setUsers([]);
        }
      } catch (error) {
        if (!cancelled) {
          setNotice({
            type: 'error',
            message: getApiErrorMessage(error),
          });
        }
      } finally {
        if (!cancelled) {
          setLoadingSession(false);
        }
      }
    }

    void syncSession();

    return () => {
      cancelled = true;
    };
  }, [session?.token]);

  function showNotice(type: NoticeState['type'], message: string) {
    setNotice({ type, message });
  }

  async function handleLogin() {
    if (!authForm.email.trim() || !authForm.password.trim()) {
      showNotice('error', 'Escribe tu correo y contraseña.');
      return;
    }

    try {
      const response = await loginUser({
        email: authForm.email.trim().toLowerCase(),
        password: authForm.password,
      });

      setSession({
        token: response.access_token,
        user: response.user ?? {},
      });
      setAuthForm((current) => ({ ...current, password: '' }));
      setSection('home');
      setEditingProductId(null);
      setEditingUserId(null);
      setRecordForm(initialRecordForm);
      setUserForm(initialUserForm);
      showNotice('success', 'Sesión iniciada con éxito.');
    } catch (error) {
      showNotice('error', getApiErrorMessage(error));
    }
  }

  async function refreshProducts() {
    if (!session?.token) {
      return;
    }

    try {
      setLoadingProducts(true);
      const response = await listProducts(session.token);
      setProducts(response.items ?? []);
    } catch (error) {
      showNotice('error', getApiErrorMessage(error));
    } finally {
      setLoadingProducts(false);
    }
  }

  async function refreshUsers() {
    if (!session?.token || !canManageUsers) {
      return;
    }

    try {
      setLoadingUsers(true);
      const response = await listUsers(session.token);
      setUsers(response.items ?? []);
    } catch (error) {
      showNotice('error', getApiErrorMessage(error));
    } finally {
      setLoadingUsers(false);
    }
  }

  function resetRecordForm() {
    setEditingProductId(null);
    setRecordForm(initialRecordForm);
  }

  function resetUserForm() {
    setEditingUserId(null);
    setUserForm(initialUserForm);
  }

  async function handleSaveRecord() {
    if (!session?.token) {
      showNotice('error', 'Debes iniciar sesión para gestionar registros.');
      return;
    }

    if (!recordForm.name.trim()) {
      showNotice('error', 'El nombre del registro es obligatorio.');
      return;
    }

    if (!recordForm.price.trim()) {
      showNotice('error', 'El precio es obligatorio.');
      return;
    }

    try {
      setSavingRecord(true);
      const payload = {
        name: recordForm.name.trim(),
        description: recordForm.description.trim(),
        price: recordForm.price.trim(),
        stock: Number(recordForm.stock || '0'),
        is_active: recordForm.isActive,
      };

      if (editingProductId) {
        await updateProduct(session.token, editingProductId, payload);
        showNotice('success', 'Registro actualizado.');
      } else {
        await createProduct(session.token, payload);
        showNotice('success', 'Registro creado.');
      }

      await refreshProducts();
      resetRecordForm();
    } catch (error) {
      showNotice('error', getApiErrorMessage(error));
    } finally {
      setSavingRecord(false);
    }
  }

  async function handleDeleteRecord(productId: number) {
    if (!session?.token) {
      return;
    }

    try {
      setSavingRecord(true);
      await deleteProduct(session.token, productId);
      showNotice('success', 'Registro eliminado.');
      if (editingProductId === productId) {
        resetRecordForm();
      }
      await refreshProducts();
    } catch (error) {
      showNotice('error', getApiErrorMessage(error));
    } finally {
      setSavingRecord(false);
    }
  }

  async function handleSaveUser() {
    if (!session?.token || !canManageUsers) {
      showNotice('error', 'Solo un administrador puede administrar usuarios.');
      return;
    }

    if (!userForm.username.trim() || !userForm.email.trim()) {
      showNotice('error', 'El usuario y el correo son obligatorios.');
      return;
    }

    if (!editingUserId && !userForm.password.trim()) {
      showNotice('error', 'La contraseña es obligatoria para crear un usuario.');
      return;
    }

    try {
      setSavingUser(true);
      if (editingUserId) {
        const payload: {
          username?: string;
          email?: string;
          password?: string;
          is_active?: boolean;
        } = {
          username: userForm.username.trim(),
          email: userForm.email.trim().toLowerCase(),
          is_active: userForm.isActive,
        };

        if (userForm.password.trim()) {
          payload.password = userForm.password.trim();
        }

        await updateUser(session.token, editingUserId, payload);
        showNotice('success', 'Usuario actualizado.');
      } else {
        await createUser(session.token, {
          username: userForm.username.trim(),
          email: userForm.email.trim().toLowerCase(),
          password: userForm.password,
          role: userForm.role,
        });
        showNotice('success', 'Usuario creado.');
      }

      await refreshUsers();
      resetUserForm();
    } catch (error) {
      showNotice('error', getApiErrorMessage(error));
    } finally {
      setSavingUser(false);
    }
  }

  async function handleDeleteUser(userId: number) {
    if (!session?.token || !canManageUsers) {
      return;
    }

    try {
      setSavingUser(true);
      await deleteUser(session.token, userId);
      showNotice('success', 'Usuario eliminado.');
      if (editingUserId === userId) {
        resetUserForm();
      }
      await refreshUsers();
    } catch (error) {
      showNotice('error', getApiErrorMessage(error));
    } finally {
      setSavingUser(false);
    }
  }

  function handleLogout() {
    setSession(null);
    setCurrentUser(null);
    setProducts([]);
    setUsers([]);
    setAuthForm(initialAuthForm);
    setRecordForm(initialRecordForm);
    setUserForm(initialUserForm);
    setEditingProductId(null);
    setEditingUserId(null);
    setSection('login');
    showNotice('info', 'Sesión cerrada.');
  }

  const appSections: Section[] = session ? (canManageUsers ? appTabs : ['home', 'profile']) : [];

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <StatusBar style={highContrast ? 'light' : 'auto'} />
      <View style={styles.decorationOne} />
      <View style={styles.decorationTwo} />
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardFill}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}>
            <View style={styles.shell}>
              {!session ? (
                <View style={styles.headerCard}>
                  <Text style={styles.kicker}>Acceso al sistema</Text>
                  <Text style={styles.appTitle}>Inicia sesión para entrar al panel</Text>
                  <Text style={styles.appDescription}>
                    El backend define tu vista: admin ve usuarios y productos, user solo productos.
                  </Text>
                </View>
              ) : (
                <View style={styles.headerCard}>
                  <Text style={styles.kicker}>Panel principal</Text>
                  <Text style={styles.appTitle}>{canManageUsers ? 'Administrador conectado' : 'Usuario conectado'}</Text>
                  <Text style={styles.appDescription}>Gestiona productos y, si tu rol lo permite, usuarios.</Text>
                  <View style={styles.badgeRow}>
                    <View style={[styles.badge, styles.badgePrimary]}>
                      <Text style={styles.badgeText}>{activeRole.toUpperCase()}</Text>
                    </View>
                    <View style={[styles.badge, styles.badgeSecondary]}>
                      <Text style={styles.badgeText}>{totalProducts} productos</Text>
                    </View>
                    {canManageUsers ? (
                      <View style={[styles.badge, styles.badgeTertiary]}>
                        <Text style={styles.badgeText}>{totalUsers} usuarios</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              )}

              {notice ? (
                <View
                  style={[
                    styles.notice,
                    notice.type === 'success' && { backgroundColor: palette.success },
                    notice.type === 'error' && { backgroundColor: palette.danger },
                    notice.type === 'info' && { backgroundColor: palette.accent },
                  ]}
                  accessibilityLiveRegion="polite"
                  accessible>
                  <Text style={styles.noticeText}>{notice.message}</Text>
                </View>
              ) : null}

              {session ? (
                <>
                  <View style={styles.tabRow} accessibilityRole="tablist">
                    {appSections.map((tab) => {
                      const selected = section === tab;
                      const label = tab === 'home' ? 'Productos' : tab === 'records' ? 'Usuarios' : 'Perfil';

                      return (
                        <Pressable
                          key={tab}
                          onPress={() => setSection(tab)}
                          style={({ pressed }) => [styles.tabButton, selected && styles.tabButtonSelected, pressed && styles.pressed]}
                          accessibilityRole="tab"
                          accessibilityState={{ selected }}
                          accessibilityLabel={label}>
                          <Text style={[styles.tabText, selected && styles.tabTextSelected]}>{label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {section === 'home' ? (
                    <View style={styles.sectionStack}>
                      <View style={styles.splitGrid}>
                        <View style={styles.formCard}>
                          <Text style={styles.sectionTitle}>{editingProductId ? 'Editar producto' : 'Nuevo producto'}</Text>
                          <Text style={styles.sectionBody}>Crea, actualiza y elimina productos.</Text>
                          <Field
                            label="Nombre"
                            value={recordForm.name}
                            onChangeText={(value) => setRecordForm((current) => ({ ...current, name: value }))}
                            placeholder="Producto"
                            styles={styles}
                          />
                          <Field
                            label="Descripción"
                            value={recordForm.description}
                            onChangeText={(value) => setRecordForm((current) => ({ ...current, description: value }))}
                            placeholder="Información breve"
                            multiline
                            styles={styles}
                          />
                          <View style={styles.inlineFields}>
                            <Field
                              label="Precio"
                              value={recordForm.price}
                              onChangeText={(value) => setRecordForm((current) => ({ ...current, price: value }))}
                              placeholder="0.00"
                              keyboardType="decimal-pad"
                              styles={styles}
                            />
                            <Field
                              label="Stock"
                              value={recordForm.stock}
                              onChangeText={(value) => setRecordForm((current) => ({ ...current, stock: value }))}
                              placeholder="0"
                              keyboardType="number-pad"
                              styles={styles}
                            />
                          </View>
                          <View style={styles.toggleRow}>
                            <Text style={styles.fieldLabel}>Activo</Text>
                            <Switch value={recordForm.isActive} onValueChange={(value) => setRecordForm((current) => ({ ...current, isActive: value }))} />
                          </View>
                          <View style={styles.formActions}>
                            <PrimaryAction
                              label={savingRecord ? 'Guardando...' : editingProductId ? 'Actualizar' : 'Crear'}
                              onPress={handleSaveRecord}
                              busy={savingRecord}
                              styles={styles}
                            />
                            <SecondaryAction label="Limpiar" onPress={resetRecordForm} styles={styles} />
                          </View>
                        </View>

                        <View style={styles.listCard}>
                          <View style={styles.listHeader}>
                            <View>
                              <Text style={styles.sectionTitle}>Productos</Text>
                              <Text style={styles.sectionBody}>Listado sincronizado con el backend.</Text>
                            </View>
                            <SecondaryAction label="Actualizar" onPress={refreshProducts} styles={styles} />
                          </View>
                          {loadingProducts ? (
                            <View style={styles.loadingRow}>
                              <ActivityIndicator color={palette.accent} />
                              <Text style={styles.sectionBody}>Cargando productos...</Text>
                            </View>
                          ) : products.length === 0 ? (
                            <Text style={styles.sectionBody}>Todavía no hay productos.</Text>
                          ) : (
                            <View style={styles.recordList}>
                              {products.map((item) => {
                                const itemId = Number(item.id ?? 0);
                                return (
                                  <View key={itemId} style={styles.recordCard}>
                                    <View style={styles.recordHeader}>
                                      <Text style={styles.recordTitle}>{String(item.name ?? 'Sin nombre')}</Text>
                                      <Text style={styles.recordStatus}>{item.is_active ? 'Activo' : 'Inactivo'}</Text>
                                    </View>
                                    <Text style={styles.recordBody}>{String(item.description ?? 'Sin descripción')}</Text>
                                    <Text style={styles.recordMeta}>
                                      Precio {formatCurrency(item.price)} · Stock {String(item.stock ?? 0)}
                                    </Text>
                                    <View style={styles.recordActions}>
                                      <SecondaryAction
                                        label="Editar"
                                        onPress={() => {
                                          setEditingProductId(itemId);
                                          setRecordForm({
                                            name: String(item.name ?? ''),
                                            description: String(item.description ?? ''),
                                            price: String(item.price ?? ''),
                                            stock: String(item.stock ?? '0'),
                                            isActive: item.is_active !== false,
                                          });
                                          setSection('home');
                                        }}
                                        styles={styles}
                                      />
                                      <SecondaryAction label="Borrar" onPress={() => void handleDeleteRecord(itemId)} styles={styles} />
                                    </View>
                                  </View>
                                );
                              })}
                            </View>
                          )}
                        </View>
                      </View>
                    </View>
                  ) : section === 'records' && canManageUsers ? (
                    <View style={styles.sectionStack}>
                      <View style={styles.splitGrid}>
                        <View style={styles.formCard}>
                          <Text style={styles.sectionTitle}>{editingUserId ? 'Editar usuario' : 'Nuevo usuario'}</Text>
                          <Text style={styles.sectionBody}>Administra cuentas del sistema.</Text>
                          <Field
                            label="Usuario"
                            value={userForm.username}
                            onChangeText={(value) => setUserForm((current) => ({ ...current, username: value }))}
                            placeholder="usuario"
                            styles={styles}
                          />
                          <Field
                            label="Correo"
                            value={userForm.email}
                            onChangeText={(value) => setUserForm((current) => ({ ...current, email: value }))}
                            placeholder="correo@ejemplo.com"
                            autoCapitalize="none"
                            keyboardType="email-address"
                            styles={styles}
                          />
                          <Field
                            label={editingUserId ? 'Nueva contraseña opcional' : 'Contraseña'}
                            value={userForm.password}
                            onChangeText={(value) => setUserForm((current) => ({ ...current, password: value }))}
                            placeholder="Contraseña"
                            secureTextEntry
                            styles={styles}
                          />
                          {editingUserId ? null : (
                            <>
                              <Text style={styles.fieldLabel}>Rol</Text>
                              <View style={styles.roleRow}>
                                {(['user', 'admin'] as const).map((role) => {
                                  const selected = userForm.role === role;
                                  return (
                                    <Pressable
                                      key={role}
                                      onPress={() => setUserForm((current) => ({ ...current, role }))}
                                      style={({ pressed }) => [styles.roleButton, selected && styles.roleButtonSelected, pressed && styles.pressed]}
                                      accessibilityRole="radio"
                                      accessibilityState={{ selected }}
                                      accessibilityLabel={role === 'user' ? 'Cuenta de usuario' : 'Cuenta de administrador'}>
                                      <Text style={[styles.roleButtonText, selected && styles.roleButtonTextSelected]}>
                                        {role === 'user' ? 'Usuario' : 'Administrador'}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            </>
                          )}
                          <View style={styles.toggleRow}>
                            <Text style={styles.fieldLabel}>Activo</Text>
                            <Switch value={userForm.isActive} onValueChange={(value) => setUserForm((current) => ({ ...current, isActive: value }))} />
                          </View>
                          <View style={styles.formActions}>
                            <PrimaryAction
                              label={savingUser ? 'Guardando...' : editingUserId ? 'Actualizar' : 'Crear'}
                              onPress={handleSaveUser}
                              busy={savingUser}
                              styles={styles}
                            />
                            <SecondaryAction label="Limpiar" onPress={resetUserForm} styles={styles} />
                          </View>
                        </View>

                        <View style={styles.listCard}>
                          <View style={styles.listHeader}>
                            <View>
                              <Text style={styles.sectionTitle}>Usuarios</Text>
                              <Text style={styles.sectionBody}>Solo disponible para administradores.</Text>
                            </View>
                            <SecondaryAction label="Actualizar" onPress={refreshUsers} styles={styles} />
                          </View>
                          {loadingUsers ? (
                            <View style={styles.loadingRow}>
                              <ActivityIndicator color={palette.accent} />
                              <Text style={styles.sectionBody}>Cargando usuarios...</Text>
                            </View>
                          ) : users.length === 0 ? (
                            <Text style={styles.sectionBody}>Todavía no hay usuarios.</Text>
                          ) : (
                            <View style={styles.recordList}>
                              {users.map((item) => {
                                const itemId = Number(item.id ?? 0);
                                return (
                                  <View key={itemId} style={styles.recordCard}>
                                    <View style={styles.recordHeader}>
                                      <Text style={styles.recordTitle}>{String(item.username ?? 'Sin usuario')}</Text>
                                      <Text style={styles.recordStatus}>{String(item.role ?? 'user')}</Text>
                                    </View>
                                    <Text style={styles.recordBody}>{String(item.email ?? '-')}</Text>
                                    <Text style={styles.recordMeta}>{item.is_active === false ? 'Inactivo' : 'Activo'}</Text>
                                    <View style={styles.recordActions}>
                                      <SecondaryAction
                                        label="Editar"
                                        onPress={() => {
                                          setEditingUserId(itemId);
                                          setUserForm({
                                            username: String(item.username ?? ''),
                                            email: String(item.email ?? ''),
                                            password: '',
                                            role: String(item.role ?? 'user') as 'user' | 'admin',
                                            isActive: item.is_active !== false,
                                          });
                                          setSection('records');
                                        }}
                                        styles={styles}
                                      />
                                      <SecondaryAction label="Borrar" onPress={() => void handleDeleteUser(itemId)} styles={styles} />
                                    </View>
                                  </View>
                                );
                              })}
                            </View>
                          )}
                        </View>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.panelGrid}>
                      <View style={styles.formCard}>
                        <Text style={styles.sectionTitle}>Perfil</Text>
                        <Text style={styles.sectionBody}>Revisa tu cuenta y ajusta accesibilidad.</Text>
                        <InfoRow label="Usuario" value={activeUser?.username ?? 'Sin sesión'} styles={styles} />
                        <InfoRow label="Correo" value={activeUser?.email ?? '-'} styles={styles} />
                        <InfoRow label="Rol" value={activeRole} styles={styles} />
                        <InfoRow label="Estado" value={activeUser?.is_active === false ? 'Inactivo' : 'Activo'} styles={styles} />
                        <SecondaryAction label="Cerrar sesión" onPress={handleLogout} styles={styles} />
                      </View>

                      <View style={styles.formCard}>
                        <Text style={styles.sectionTitle}>Accesibilidad</Text>
                        <ToggleRow label="Alto contraste" description="Mejora el contraste visual para lectura en distintos contextos." value={highContrast} onValueChange={setHighContrast} styles={styles} />
                        <ToggleRow label="Texto escalable" description="Aumenta o reduce la tipografía del prototipo." value={textScale > 1} onValueChange={() => setTextScale((current) => (current > 1 ? 1 : 1.15))} styles={styles} />
                        <View style={styles.scaleRow}>
                          <SecondaryAction label="A-" onPress={() => setTextScale(0.9)} styles={styles} />
                          <SecondaryAction label="A" onPress={() => setTextScale(1)} styles={styles} />
                          <SecondaryAction label="A+" onPress={() => setTextScale(1.15)} styles={styles} />
                        </View>
                        <ToggleRow label="Reducir movimiento" description="Disminuye el peso visual de transiciones y efectos." value={reduceMotion} onValueChange={setReduceMotion} styles={styles} />
                      </View>
                    </View>
                  )}
                </>
              ) : (
                <View style={styles.panelGrid}>
                  <View style={styles.formCard}>
                    <Text style={styles.sectionTitle}>Login</Text>
                    <Text style={styles.sectionBody}>Usa tu correo y contraseña para entrar.</Text>
                    <Field
                      label="Correo"
                      value={authForm.email}
                      onChangeText={(value) => setAuthForm((current) => ({ ...current, email: value }))}
                      placeholder="correo@ejemplo.com"
                      autoCapitalize="none"
                      keyboardType="email-address"
                      styles={styles}
                    />
                    <Field
                      label="Contraseña"
                      value={authForm.password}
                      onChangeText={(value) => setAuthForm((current) => ({ ...current, password: value }))}
                      placeholder="Ingresa tu contraseña"
                      secureTextEntry
                      styles={styles}
                    />
                    <PrimaryAction label={loadingSession ? 'Validando...' : 'Entrar'} onPress={handleLogin} busy={loadingSession} styles={styles} />
                  </View>
                </View>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  autoCapitalize,
  keyboardType,
  multiline,
  styles,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: 'default' | 'email-address' | 'number-pad' | 'decimal-pad';
  multiline?: boolean;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.fieldBlock}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={styles.placeholder.color}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize ?? 'sentences'}
        keyboardType={keyboardType ?? 'default'}
        multiline={multiline}
        style={[styles.input, multiline && styles.inputMultiline]}
        accessibilityLabel={label}
      />
    </View>
  );
}

function PrimaryAction({
  label,
  onPress,
  busy,
  styles,
}: {
  label: string;
  onPress: () => void;
  busy: boolean;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, busy && styles.disabled]}
      accessibilityRole="button"
      accessibilityLabel={label}>
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

function SecondaryAction({
  label,
  onPress,
  styles,
}: {
  label: string;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}>
      <Text style={styles.secondaryButtonText}>{label}</Text>
    </Pressable>
  );
}

function SideCard({
  title,
  body,
  chips,
  styles,
}: {
  title: string;
  body: string;
  chips: string[];
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.sideCard}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionBody}>{body}</Text>
      <View style={styles.chipWrap}>
        {chips.map((chip) => (
          <View key={chip} style={styles.chip}>
            <Text style={styles.chipText}>{chip}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function StatCard({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function InfoRow({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

function ToggleRow({
  label,
  description,
  value,
  onValueChange,
  styles,
}: {
  label: string;
  description: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.toggleBlock}>
      <View style={styles.toggleCopy}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <Text style={styles.sectionBody}>{description}</Text>
      </View>
      <Switch value={value} onValueChange={onValueChange} />
    </View>
  );
}

function createStyles(palette: Palette, isWide: boolean, textScale: number, reduceMotion: boolean) {
  const scale = (value: number) => Math.round(value * textScale);

  return StyleSheet.create({
    screen: { flex: 1 },
    safeArea: { flex: 1 },
    keyboardFill: { flex: 1 },
    scrollContent: {
      flexGrow: 1,
      paddingHorizontal: Spacing.three,
      paddingBottom: Spacing.six,
    },
    shell: {
      width: '100%',
      maxWidth: 1120,
      alignSelf: 'center',
      gap: Spacing.four,
    },
    headerCard: {
      backgroundColor: palette.surface,
      borderRadius: 28,
      padding: Spacing.five,
      borderWidth: 1,
      borderColor: palette.border,
      gap: Spacing.three,
      elevation: 2,
    },
    kicker: {
      textTransform: 'uppercase',
      letterSpacing: 1.2,
      fontSize: scale(12),
      fontWeight: '700',
      color: palette.accent,
    },
    appTitle: {
      fontSize: scale(isWide ? 32 : 26),
      lineHeight: scale(isWide ? 38 : 32),
      fontWeight: '800',
      color: palette.text,
      maxWidth: 820,
    },
    appDescription: {
      fontSize: scale(16),
      lineHeight: scale(24),
      color: palette.muted,
      maxWidth: 820,
    },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
    badge: {
      paddingHorizontal: Spacing.three,
      paddingVertical: Spacing.one,
      borderRadius: 999,
    },
    badgePrimary: { backgroundColor: '#dbeafe' },
    badgeSecondary: { backgroundColor: '#dcfce7' },
    badgeTertiary: { backgroundColor: '#fef3c7' },
    badgeText: {
      fontSize: scale(13),
      fontWeight: '700',
      color: '#0f172a',
    },
    notice: {
      borderRadius: 18,
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
    },
    noticeText: { color: '#fff', fontSize: scale(14), fontWeight: '700' },
    tabRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.two,
    },
    tabButton: {
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.two,
      borderRadius: 999,
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.border,
    },
    tabButtonSelected: {
      backgroundColor: palette.accent,
      borderColor: palette.accent,
    },
    tabText: {
      fontSize: scale(14),
      fontWeight: '700',
      color: palette.text,
    },
    tabTextSelected: { color: '#fff' },
    pressed: { opacity: reduceMotion ? 1 : 0.78 },
    panelGrid: {
      flexDirection: isWide ? 'row' : 'column',
      gap: Spacing.three,
    },
    formCard: {
      flex: 1,
      backgroundColor: palette.surface,
      borderRadius: 24,
      padding: Spacing.four,
      gap: Spacing.three,
      borderWidth: 1,
      borderColor: palette.border,
    },
    sideCard: {
      flex: 1,
      backgroundColor: palette.surfaceAlt,
      borderRadius: 24,
      padding: Spacing.four,
      gap: Spacing.three,
      borderWidth: 1,
      borderColor: palette.border,
    },
    sectionTitle: {
      fontSize: scale(24),
      lineHeight: scale(30),
      fontWeight: '800',
      color: palette.text,
    },
    sectionBody: {
      fontSize: scale(15),
      lineHeight: scale(22),
      color: palette.muted,
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Spacing.two,
    },
    chip: {
      paddingHorizontal: Spacing.three,
      paddingVertical: Spacing.one,
      backgroundColor: palette.surface,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: palette.border,
    },
    chipText: {
      fontSize: scale(13),
      fontWeight: '700',
      color: palette.text,
    },
    fieldBlock: { gap: Spacing.one },
    fieldLabel: {
      fontSize: scale(14),
      fontWeight: '700',
      color: palette.text,
    },
    input: {
      minHeight: 52,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.background,
      paddingHorizontal: Spacing.three,
      paddingVertical: Platform.OS === 'ios' ? Spacing.three : Spacing.two,
      fontSize: scale(16),
      color: palette.text,
    },
    inputMultiline: {
      minHeight: 96,
      textAlignVertical: 'top',
    },
    placeholder: { color: palette.muted },
    primaryButton: {
      minHeight: 52,
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      borderRadius: 16,
      backgroundColor: palette.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryButtonText: {
      fontSize: scale(15),
      fontWeight: '800',
      color: '#fff',
    },
    secondaryButton: {
      minHeight: 48,
      paddingHorizontal: Spacing.three,
      paddingVertical: Spacing.two,
      borderRadius: 14,
      backgroundColor: palette.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: palette.border,
    },
    secondaryButtonText: {
      fontSize: scale(14),
      fontWeight: '700',
      color: palette.text,
    },
    disabled: { opacity: 0.68 },
    roleRow: {
      flexDirection: 'row',
      gap: Spacing.two,
      flexWrap: 'wrap',
    },
    roleButton: {
      paddingHorizontal: Spacing.three,
      paddingVertical: Spacing.two,
      borderRadius: 999,
      backgroundColor: palette.surfaceAlt,
      borderWidth: 1,
      borderColor: palette.border,
    },
    roleButtonSelected: {
      backgroundColor: palette.accentStrong,
      borderColor: palette.accentStrong,
    },
    roleButtonText: {
      fontSize: scale(14),
      fontWeight: '700',
      color: palette.text,
    },
    roleButtonTextSelected: { color: '#fff' },
    sectionStack: { gap: Spacing.three },
    heroCard: {
      backgroundColor: palette.surface,
      borderRadius: 28,
      padding: Spacing.five,
      gap: Spacing.three,
      borderWidth: 1,
      borderColor: palette.border,
    },
    heroTopRow: {
      flexDirection: isWide ? 'row' : 'column',
      gap: Spacing.three,
      alignItems: isWide ? 'flex-start' : 'stretch',
      justifyContent: 'space-between',
    },
    heroTextBlock: { flex: 1, gap: Spacing.two },
    heroLabel: {
      fontSize: scale(13),
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 1.1,
      color: palette.accentStrong,
    },
    heroTitle: {
      fontSize: scale(isWide ? 28 : 24),
      lineHeight: scale(isWide ? 34 : 30),
      fontWeight: '800',
      color: palette.text,
    },
    heroBody: {
      fontSize: scale(16),
      lineHeight: scale(24),
      color: palette.muted,
    },
    heroBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: Spacing.four,
      paddingVertical: Spacing.three,
      borderRadius: 18,
      backgroundColor: palette.accent,
    },
    heroBadgeText: {
      fontSize: scale(15),
      fontWeight: '800',
      color: '#fff',
    },
    metricRow: {
      flexDirection: isWide ? 'row' : 'column',
      gap: Spacing.two,
    },
    statCard: {
      flex: 1,
      backgroundColor: palette.surfaceAlt,
      borderRadius: 20,
      padding: Spacing.three,
      borderWidth: 1,
      borderColor: palette.border,
    },
    statLabel: {
      fontSize: scale(13),
      fontWeight: '700',
      color: palette.muted,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    statValue: {
      fontSize: scale(22),
      lineHeight: scale(28),
      fontWeight: '800',
      color: palette.text,
    },
    splitGrid: {
      flexDirection: isWide ? 'row' : 'column',
      gap: Spacing.three,
    },
    inlineFields: {
      flexDirection: isWide ? 'row' : 'column',
      gap: Spacing.three,
    },
    formActions: {
      flexDirection: isWide ? 'row' : 'column',
      gap: Spacing.two,
    },
    listCard: {
      flex: 1.2,
      backgroundColor: palette.surface,
      borderRadius: 24,
      padding: Spacing.four,
      gap: Spacing.three,
      borderWidth: 1,
      borderColor: palette.border,
    },
    listHeader: {
      flexDirection: isWide ? 'row' : 'column',
      justifyContent: 'space-between',
      alignItems: isWide ? 'center' : 'stretch',
      gap: Spacing.two,
    },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.two,
    },
    recordList: { gap: Spacing.two },
    recordCard: {
      padding: Spacing.three,
      borderRadius: 18,
      backgroundColor: palette.surfaceAlt,
      borderWidth: 1,
      borderColor: palette.border,
      gap: Spacing.one,
    },
    recordHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: Spacing.two,
    },
    recordTitle: {
      fontSize: scale(17),
      fontWeight: '800',
      color: palette.text,
      flex: 1,
    },
    recordStatus: {
      fontSize: scale(12),
      fontWeight: '800',
      color: palette.accent,
      textTransform: 'uppercase',
    },
    recordBody: {
      fontSize: scale(14),
      lineHeight: scale(20),
      color: palette.muted,
    },
    recordMeta: {
      fontSize: scale(13),
      fontWeight: '700',
      color: palette.text,
    },
    recordActions: {
      flexDirection: 'row',
      gap: Spacing.two,
      flexWrap: 'wrap',
    },
    toggleBlock: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: Spacing.three,
      paddingVertical: Spacing.one,
    },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: Spacing.three,
    },
    toggleCopy: { flex: 1, gap: Spacing.half },
    scaleRow: {
      flexDirection: 'row',
      gap: Spacing.two,
      flexWrap: 'wrap',
    },
    infoRow: { paddingVertical: Spacing.one, gap: Spacing.half },
    infoLabel: {
      fontSize: scale(13),
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      color: palette.muted,
    },
    infoValue: {
      fontSize: scale(16),
      fontWeight: '700',
      color: palette.text,
    },
    decorationOne: {
      position: 'absolute',
      top: -140,
      right: -80,
      width: 260,
      height: 260,
      borderRadius: 260,
      backgroundColor: 'rgba(15,118,110,0.18)',
    },
    decorationTwo: {
      position: 'absolute',
      left: -120,
      top: 260,
      width: 220,
      height: 220,
      borderRadius: 220,
      backgroundColor: 'rgba(234,88,12,0.14)',
    },
  });
}
