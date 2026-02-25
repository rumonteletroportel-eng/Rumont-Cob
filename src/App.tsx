/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, 
  Handshake, 
  Calendar, 
  TrendingUp, 
  Plus, 
  CheckCircle2, 
  AlertCircle, 
  LayoutDashboard,
  MapPin,
  DollarSign,
  History,
  Bell,
  Edit2,
  Trash2,
  Printer,
  Settings,
  LogOut
} from 'lucide-react';
import LoginScreen from './components/LoginScreen';
import SettingsScreen from './components/SettingsScreen';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from './services/supabaseService';

type Collector = {
  id: number;
  name: string;
  commission_rate: number;
  visit_count: number;
  total_commission: number;
  total_collected: number;
  active: boolean;
};

type Client = {
  id: number;
  code: string;
  name: string;
  address?: string;
  phone?: string;
};

type Negotiation = {
  id: number;
  client_id: number;
  collector_id: number;
  client_name?: string; // Legacy
  client_code?: string; // Legacy
  collector_name?: string; // Legacy
  clients?: { name: string; code: string }; // Supabase Join
  collectors?: { name: string }; // Supabase Join
  negotiation_date: string;
  has_down_payment: boolean;
  paid_amount: number;
  total_debt_amount?: number;
  remaining_amount?: number;
  status: 'Negotiating' | 'Paying Installments' | 'Settled';
  commission_amount: number;
};

type Schedule = {
  id: number;
  collector_id: number;
  client_id: number;
  collectors?: { name: string }; // Supabase Join
  clients?: { name: string }; // Supabase Join
  scheduled_date: string;
  description: string;
  completed: boolean;
};

type EditableNegotiation = Omit<Negotiation, 'collector_id'> & {
  collector_id: string;
};

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'collectors' | 'negotiations' | 'schedules' | 'clients' | 'settings'>('dashboard');
  const [showSettings, setShowSettings] = useState(false);
  const [collectors, setCollectors] = useState<Collector[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [negotiations, setNegotiations] = useState<Negotiation[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [currentNegotiation, setCurrentNegotiation] = useState<EditableNegotiation | null>(null);
  const [isEditingSchedule, setIsEditingSchedule] = useState(false);
  const [currentSchedule, setCurrentSchedule] = useState<Schedule | null>(null);
  const [isEditingCollector, setIsEditingCollector] = useState(false);
  const [currentCollector, setCurrentCollector] = useState<Collector | null>(null);

  // Form states
  const [newCollector, setNewCollector] = useState({ name: '', commission_rate: 0, active: true });
  const [newNegotiation, setNewNegotiation] = useState({
    client_code: '',
    client_name: '',
    collector_id: '',
    negotiation_date: new Date().toISOString().split('T')[0],
    paid_amount: 0,
    total_debt_amount: 0,
    status: 'Negotiating'
  });
  const [newSchedule, setNewSchedule] = useState({
    collector_id: '',
    client_id: '',
    scheduled_date: '',
    description: ''
  });
  const [newClient, setNewClient] = useState({ code: '', name: '', address: '', phone: '' });
  const [isEditingClient, setIsEditingClient] = useState(false);
  const [currentClient, setCurrentClient] = useState<Client | null>(null);

  const [showAlert, setShowAlert] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [showScheduleAlert, setShowScheduleAlert] = useState(false);
  const [scheduleAlertMessage, setScheduleAlertMessage] = useState('');

  const [collectorFilter, setCollectorFilter] = useState('');
  const [clientCodeFilter, setClientCodeFilter] = useState('');

  const checkAuthStatus = async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      setIsAuthenticated(!!session);
    } catch (error) {
      console.error('Error checking auth status:', error);
      setIsAuthenticated(false);
    }
  };

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('Error logging out:', error);
        return;
      }
      setIsAuthenticated(false);
      setActiveTab('dashboard'); // Reset tab on logout
    } catch (error) {
      console.error('Error logging out:', error);
    }
  };

  const filteredNegotiations = useMemo(() => {
    let filtered = negotiations;

    if (collectorFilter) {
      filtered = filtered.filter(neg => neg.collector_id === parseInt(collectorFilter));
    }

    if (clientCodeFilter) {
      filtered = filtered.filter(neg => neg.client_code.toLowerCase().includes(clientCodeFilter.toLowerCase()));
    }

    return filtered;
  }, [negotiations, collectorFilter, clientCodeFilter]);

  const fetchData = async () => {
    try {
      const [statsRes, clientsRes, negRes, schedRes] = await Promise.all([
        fetch('/api/stats'),
        supabase.from('clients').select('*'),
        supabase.from('negotiations').select('*, clients(name, code), collectors(name)').order('negotiation_date', { ascending: false }),
        supabase.from('schedules').select('*, collectors(name), clients(name)').eq('completed', false).order('scheduled_date', { ascending: true })
      ]);
      
      setCollectors(await statsRes.json());
      setClients(clientsRes.data || []);
      setNegotiations(negRes.data || []);
      setSchedules(schedRes.data || []);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(!!session);
      if (session) {
        fetchData(); // Refetch data if user logs in
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
    }
  }, [isAuthenticated]);

  const handleAddCollector = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('collectors').insert([{ 
      name: newCollector.name, 
      commission_rate: newCollector.commission_rate,
      active: true 
    }]);
    if (error) {
      console.error('Error adding collector:', error);
      alert(error.message);
      return;
    }
    setNewCollector({ name: '', commission_rate: 0, active: true });
    fetchData();
  };

  const handleEditCollectorClick = (collector: Collector) => {
    setCurrentCollector(collector);
    setIsEditingCollector(true);
  };

  const handleUpdateCollector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCollector) return;

    const { error } = await supabase.from('collectors').update({
      name: currentCollector.name,
      commission_rate: currentCollector.commission_rate,
      active: currentCollector.active
    }).eq('id', currentCollector.id);

    if (error) {
      alert('Erro ao atualizar cobrador: ' + error.message);
      return;
    }
    setIsEditingCollector(false);
    setCurrentCollector(null);
    fetchData();
  };

  const handleDeleteCollector = async (id: number) => {
    if (window.confirm('Tem certeza que deseja excluir este cobrador?')) {
      try {
        // Check for active links
        const { data: negs } = await supabase.from('negotiations').select('id').eq('collector_id', id).limit(1);
        const { data: scheds } = await supabase.from('schedules').select('id').eq('collector_id', id).limit(1);

        if ((negs && negs.length > 0) || (scheds && scheds.length > 0)) {
          if (window.confirm('Este cobrador possui vínculos ativos (negociações ou agendamentos). Deseja apenas inativá-lo?')) {
            const { error: updateError } = await supabase.from('collectors').update({ active: false }).eq('id', id);
            if (updateError) {
              console.error('Erro ao inativar cobrador:', updateError);
              alert('Erro ao inativar cobrador: ' + updateError.message);
            } else {
              fetchData();
            }
          }
          return;
        }

        const { error } = await supabase.from('collectors').delete().eq('id', id);
        if (error) {
          console.error('Erro detalhado na exclusão do cobrador:', error);
          alert(`Erro ao excluir cobrador: ${error.message} (Código: ${error.code})`);
          return;
        }
        fetchData();
      } catch (err) {
        console.error('Erro inesperado ao excluir cobrador:', err);
        alert('Erro inesperado ao excluir cobrador.');
      }
    }
  };

  const handleAddNegotiation = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // First ensure client exists
    let client_id: number;
    const { data: existingClient, error: clientFetchError } = await supabase
      .from('clients')
      .select('id')
      .eq('code', newNegotiation.client_code)
      .single();

    if (clientFetchError || !existingClient) {
      const { data: newClientData, error: clientCreateError } = await supabase
        .from('clients')
        .insert([{ code: newNegotiation.client_code, name: newNegotiation.client_name }])
        .select()
        .single();
      
      if (clientCreateError) {
        alert('Erro ao criar cliente: ' + clientCreateError.message);
        return;
      }
      client_id = newClientData.id;
    } else {
      client_id = existingClient.id;
    }

    // Get collector commission rate
    const { data: collector, error: collectorError } = await supabase
      .from('collectors')
      .select('commission_rate')
      .eq('id', newNegotiation.collector_id)
      .single();

    if (collectorError) {
      alert('Erro ao buscar cobrador: ' + collectorError.message);
      return;
    }

    const commission_amount = (newNegotiation.paid_amount * collector.commission_rate) / 100;
    const remaining_amount = newNegotiation.total_debt_amount - newNegotiation.paid_amount;

    const { data: negData, error: negError } = await supabase
      .from('negotiations')
      .insert([{
        client_id,
        collector_id: parseInt(newNegotiation.collector_id),
        negotiation_date: newNegotiation.negotiation_date,
        has_down_payment: newNegotiation.paid_amount > 0,
        paid_amount: newNegotiation.paid_amount,
        total_debt_amount: newNegotiation.total_debt_amount,
        remaining_amount,
        status: newNegotiation.status,
        commission_amount
      }])
      .select()
      .single();

    if (negError) {
      alert('Erro ao lançar negociação: ' + negError.message);
      return;
    }
    
    // Also record a visit automatically
    await supabase.from('visits').insert([{
      collector_id: parseInt(newNegotiation.collector_id),
      client_id,
      visit_date: newNegotiation.negotiation_date,
      notes: `Negociação realizada: ${newNegotiation.status}`
    }]);

    setNewNegotiation({
      client_code: '',
      client_name: '',
      collector_id: '',
      negotiation_date: new Date().toISOString().split('T')[0],
      paid_amount: 0,
      total_debt_amount: 0,
      status: 'Negotiating'
    });
    fetchData();
  };

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('schedules').insert([{
      collector_id: parseInt(newSchedule.collector_id),
      client_id: parseInt(newSchedule.client_id),
      scheduled_date: newSchedule.scheduled_date,
      description: newSchedule.description
    }]);
    
    if (error) {
      alert('Erro ao agendar: ' + error.message);
      return;
    }
    setNewSchedule({ collector_id: '', client_id: '', scheduled_date: '', description: '' });
    fetchData();
  };

  const completeSchedule = async (id: number) => {
    const { error } = await supabase.from('schedules').update({ completed: true }).eq('id', id);
    if (error) {
      alert('Erro ao completar agendamento: ' + error.message);
      return;
    }
    fetchData();
  };

  const handleEditScheduleClick = (schedule: Schedule) => {
    setCurrentSchedule(schedule);
    setIsEditingSchedule(true);
  };

  const handleUpdateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSchedule) return;

    const { error } = await supabase.from('schedules').update({
      collector_id: parseInt(currentSchedule.collector_id as any),
      client_id: parseInt(currentSchedule.client_id as any),
      scheduled_date: currentSchedule.scheduled_date,
      description: currentSchedule.description,
    }).eq('id', currentSchedule.id);

    if (error) {
      alert('Erro ao atualizar agendamento: ' + error.message);
      return;
    }
    setIsEditingSchedule(false);
    setCurrentSchedule(null);
    fetchData();
  };

  const handleDeleteSchedule = async (id: number) => {
    if (window.confirm('Tem certeza que deseja excluir este agendamento?')) {
      const { error } = await supabase.from('schedules').delete().eq('id', id);
      if (error) {
        console.error('Erro detalhado na exclusão do agendamento:', error);
        alert(`Erro ao excluir agendamento: ${error.message} (Código: ${error.code})`);
        return;
      }
      fetchData();
      setScheduleAlertMessage('Agendamento excluído com sucesso!');
      setShowScheduleAlert(true);
    }
  };

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('clients').insert([newClient]);
    if (error) {
      alert('Erro ao cadastrar cliente: ' + error.message);
      return;
    }
    setNewClient({ code: '', name: '', address: '', phone: '' });
    fetchData();
  };

  const handleEditClientClick = (client: Client) => {
    setCurrentClient(client);
    setIsEditingClient(true);
  };

  const handleUpdateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClient) return;

    const { error } = await supabase.from('clients').update(currentClient).eq('id', currentClient.id);
    if (error) {
      alert('Erro ao atualizar cliente: ' + error.message);
      return;
    }
    setIsEditingClient(false);
    setCurrentClient(null);
    fetchData();
  };

  const handleDeleteClient = async (id: number) => {
    if (window.confirm('Tem certeza que deseja excluir este cliente?')) {
      const { error } = await supabase.from('clients').delete().eq('id', id);
      if (error) {
        console.error('Erro detalhado na exclusão do cliente:', error);
        alert(`Erro ao excluir cliente: ${error.message} (Código: ${error.code})`);
        return;
      }
      fetchData();
      setAlertMessage('Cliente excluído com sucesso!');
      setShowAlert(true);
    }
  };

  const checkAlerts = () => {
    const today = new Date().toISOString().split('T')[0];
    return schedules.filter(s => s.scheduled_date === today);
  };

  const searchClientByCode = (code: string) => {
    return clients.find(client => client.code === code);
  };

  const alerts = checkAlerts();

  const handleEditClick = (negotiation: Negotiation) => {
    setCurrentNegotiation({
      ...negotiation,
      collector_id: negotiation.collector_id.toString(), // Convert to string for select input
      has_down_payment: !!negotiation.has_down_payment, // Ensure boolean
      total_debt_amount: negotiation.total_debt_amount || 0, // Default to 0 if null
      paid_amount: negotiation.paid_amount || 0,
    } as EditableNegotiation);
    setIsEditing(true);
  };

  const handleUpdateNegotiation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentNegotiation) return;

    // Validation
    if (currentNegotiation.status === 'Negotiating' && (!currentNegotiation.total_debt_amount || currentNegotiation.total_debt_amount <= 0)) {
      alert("Valor total do débito é obrigatório para negociações.");
      return;
    }
    if (currentNegotiation.total_debt_amount && currentNegotiation.paid_amount > currentNegotiation.total_debt_amount) {
      alert("O valor pago não pode ser maior que o valor total do débito.");
      return;
    }

    const { error } = await supabase.from('negotiations').update({
      client_id: currentNegotiation.client_id,
      collector_id: parseInt(currentNegotiation.collector_id),
      negotiation_date: currentNegotiation.negotiation_date,
      has_down_payment: currentNegotiation.paid_amount > 0,
      paid_amount: currentNegotiation.paid_amount,
      total_debt_amount: currentNegotiation.total_debt_amount,
      remaining_amount: (currentNegotiation.total_debt_amount || 0) - (currentNegotiation.paid_amount || 0),
      status: currentNegotiation.status,
    }).eq('id', currentNegotiation.id);

    if (error) {
      alert('Erro ao atualizar negociação: ' + error.message);
      return;
    }
    setIsEditing(false);
    setCurrentNegotiation(null);
    fetchData();
  };

  const handleDeleteNegotiation = async (id: number) => {
    if (window.confirm('Tem certeza que deseja excluir esta negociação?')) {
      const { error } = await supabase.from('negotiations').delete().eq('id', id);
      if (error) {
        console.error('Erro detalhado na exclusão da negociação:', error);
        alert(`Erro ao excluir negociação: ${error.message} (Código: ${error.code})`);
        return;
      }
      fetchData();
      setAlertMessage('Negociação excluída com sucesso!');
      setShowAlert(true);
    }
  };

  const handlePrintReport = () => {
    const printContent = `
      <style>
        @page { size: A4 portrait; margin: 2cm; }
        body { font-family: 'Inter', sans-serif; margin: 0; padding: 0; }
        .header { text-align: center; margin-bottom: 20px; }
        .header h1 { font-size: 24px; margin: 0; }
        .header p { font-size: 14px; color: #555; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
        th { background-color: #f2f2f2; }
        .status-negotiating { background-color: #e0e7ff; color: #4f46e5; padding: 2px 6px; border-radius: 4px; font-weight: bold; }
        .status-installments { background-color: #fffbe0; color: #d97706; padding: 2px 6px; border-radius: 4px; font-weight: bold; }
        .status-settled { background-color: #e0ffe0; color: #10b981; padding: 2px 6px; border-radius: 4px; font-weight: bold; }
        .text-right { text-align: right; }
        .text-center { text-align: center; }
      </style>
      <div class="header">
        <h1>Relatório de Negociações - Rumont Gestão de Cobranças</h1>
        <p>Data de Emissão: ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}</p>
      </div>
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Cliente</th>
            <th>Cobrador</th>
            <th>Tipo</th>
            <th>Vlr. Débito</th>
            <th>Vlr. Pago</th>
            <th>Vlr. Restante</th>
            <th>Comissão</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${negotiations.map(neg => `
            <tr>
              <td>${new Date(neg.negotiation_date).toLocaleDateString('pt-BR')}</td>
              <td>${neg.clients?.name || 'N/A'} (Cód: ${neg.clients?.code || 'N/A'})</td>
              <td>${neg.collectors?.name || 'N/A'}</td>
              <td>${neg.has_down_payment ? 'Com Entrada' : 'Sem Entrada'}</td>
              <td class="text-right">${neg.status === 'Negotiating' ? `R$ ${(neg.total_debt_amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '-'}</td>
              <td class="text-right">R$ ${(neg.paid_amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
              <td class="text-right">${neg.status === 'Negotiating' ? `R$ ${(neg.remaining_amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '-'}</td>
              <td class="text-right">R$ ${(neg.commission_amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
              <td class="text-center">
                <span class="${
                  neg.status === 'Settled' ? 'status-settled' :
                  neg.status === 'Paying Installments' ? 'status-installments' :
                  'status-negotiating'
                }">
                  ${neg.status === 'Settled' ? 'Quitado' :
                    neg.status === 'Paying Installments' ? 'Parcelado' : 'Negociando'}
                </span>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(printContent);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
    } else {
      alert('Seu navegador bloqueou o popup de impressão. Por favor, permita popups para este site.');
    }
  };

  const handlePrintSchedulesReport = () => {
    const todaySchedules = schedules.filter(s => s.scheduled_date === new Date().toISOString().split('T')[0]);

    if (todaySchedules.length === 0) {
      alert('Não há agendamentos para hoje para imprimir.');
      return;
    }

    const printContent = `
      <style>
        @page { size: A4 portrait; margin: 2cm; }
        body { font-family: 'Inter', sans-serif; margin: 0; padding: 0; }
        .header { text-align: center; margin-bottom: 20px; }
        .header h1 { font-size: 24px; margin: 0; }
        .header p { font-size: 14px; color: #555; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
        th { background-color: #f2f2f2; }
        .status-today { background-color: #fffbe0; color: #d97706; padding: 2px 6px; border-radius: 4px; font-weight: bold; }
        .text-right { text-align: right; }
        .text-center { text-align: center; }
      </style>
      <div class="header">
        <h1>Relatório de Agendamentos do Dia - Rumont Gestão de Cobranças</h1>
        <p>Data de Emissão: ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR')}</p>
        <p>Agendamentos para: ${new Date().toLocaleDateString('pt-BR')}</p>
      </div>
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Cliente</th>
            <th>Cobrador</th>
            <th>Descrição</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${todaySchedules.map(schedule => `
            <tr>
              <td>${new Date(schedule.scheduled_date).toLocaleDateString('pt-BR')}</td>
              <td>${schedule.clients?.name || 'N/A'}</td>
              <td>${schedule.collectors?.name || 'N/A'}</td>
              <td>${schedule.description}</td>
              <td class="text-center">
                <span class="status-today">Hoje</span>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(printContent);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
    } else {
      alert('Seu navegador bloqueou o popup de impressão. Por favor, permita popups para este site.');
    }
  };

  if (!isAuthenticated) {
    return <LoginScreen onLoginSuccess={() => setIsAuthenticated(true)} />;
  }

  if (loading) return (
    <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 font-sans">
      {/* Sidebar */}
      <aside className="fixed left-0 top-0 h-full w-64 bg-white border-r border-zinc-200 p-6 z-50">
        <div className="flex items-center gap-3 mb-10">
          <div className="bg-indigo-600 p-2 rounded-xl">
            <TrendingUp className="text-white w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight leading-none">Rumont</h1>
            <span className="text-[10px] text-zinc-400 font-mono">v1.0.1</span>
          </div>
        </div>

        <nav className="space-y-2">
          {[
            { id: 'dashboard', icon: LayoutDashboard, label: 'Painel Geral' },
            { id: 'collectors', icon: Users, label: 'Cobradores' },
            { id: 'negotiations', icon: Handshake, label: 'Negociações' },
            { id: 'schedules', icon: Calendar, label: 'Agendamentos' },
            { id: 'clients', icon: Users, label: 'Clientes' },
            { id: 'settings', icon: Settings, label: 'Configurações' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id as any);
                setShowSettings(item.id === 'settings');
              }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                activeTab === item.id 
                  ? 'bg-indigo-50 text-indigo-600 font-medium' 
                  : 'text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900'
              }`}
            >
              <item.icon size={20} />
              {item.label}
            </button>
          ))}
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 mt-4"
          >
            <LogOut size={20} />
            Sair
          </button>
        </nav>

        {alerts.length > 0 && (
          <button
            onClick={() => setActiveTab('schedules')}
            className="mt-10 p-4 bg-amber-50 rounded-2xl border border-amber-100 w-full text-left"
          >
            <div className="flex items-center gap-2 text-amber-700 font-semibold mb-2">
              <Bell size={16} />
              <span>Alertas de Hoje</span>
            </div>
            <p className="text-xs text-amber-600">Você tem {alerts.length} visitas agendadas para hoje.</p>
          </button>
        )}
      </aside>

      {/* Main Content */}
      <main className="ml-64 p-10">
        <header className="mb-10 flex justify-between items-center">
          <div>
            <h2 className="text-3xl font-bold text-zinc-900">
              {activeTab === 'dashboard' && 'Visão Geral'}
              {activeTab === 'collectors' && 'Gestão de Cobradores'}
              {activeTab === 'negotiations' && 'Negociações e Lançamentos'}
              {activeTab === 'schedules' && 'Agenda de Visitas'}
              {activeTab === 'clients' && 'Gestão de Clientes'}
              {activeTab === 'settings' && 'Configurações'}
            </h2>
            <p className="text-zinc-500 mt-1">Gestão de Cobranças Rumont</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm font-medium text-zinc-900">{new Date().toLocaleDateString('pt-BR')}</p>
              <p className="text-xs text-zinc-500">Status do Sistema: Online</p>
            </div>
          </div>
        </header>

        {showAlert && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl relative mb-6 flex items-center justify-between"
            role="alert"
          >
            <div className="flex items-center">
              <CheckCircle2 className="w-5 h-5 mr-2" />
              <span className="block sm:inline">{alertMessage}</span>
            </div>
            <button onClick={() => setShowAlert(false)} className="text-emerald-800 hover:text-emerald-900">
              <svg className="fill-current h-6 w-6" role="button" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><title>Close</title><path d="M14.348 14.849a1.2 1.2 0 0 1-1.697 0L10 11.819l-2.651 3.029a1.2 1.2 0 1 1-1.697-1.697l2.758-3.15-2.759-3.152a1.2 1.2 0 1 1 1.697-1.697L10 8.183l2.651-3.031a1.2 1.2 0 1 1 1.697 1.697l-2.758 3.152 2.758 3.15a1.2 1.2 0 0 1 0 1.698z"/></svg>
            </button>
          </motion.div>
        )}

        {showScheduleAlert && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl relative mb-6 flex items-center justify-between"
            role="alert"
          >
            <div className="flex items-center">
              <CheckCircle2 className="w-5 h-5 mr-2" />
              <span className="block sm:inline">{scheduleAlertMessage}</span>
            </div>
            <button onClick={() => setShowScheduleAlert(false)} className="text-emerald-800 hover:text-emerald-900">
              <svg className="fill-current h-6 w-6" role="button" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><title>Close</title><path d="M14.348 14.849a1.2 1.2 0 0 1-1.697 0L10 11.819l-2.651 3.029a1.2 1.2 0 1 1-1.697-1.697l2.758-3.15-2.759-3.152a1.2 1.2 0 1 1 1.697-1.697L10 8.183l2.651-3.031a1.2 1.2 0 1 1 1.697 1.697l-2.758 3.152 2.758 3.15a1.2 1.2 0 0 1 0 1.698z"/></svg>
            </button>
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm">
                  <div className="bg-indigo-50 w-12 h-12 rounded-2xl flex items-center justify-center mb-4">
                    <DollarSign className="text-indigo-600" />
                  </div>
                  <p className="text-zinc-500 text-sm font-medium">Total Arrecadado</p>
                  <h3 className="text-2xl font-bold mt-1">
                    R$ {collectors.reduce((acc, c) => acc + (c.total_collected || 0), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm">
                  <div className="bg-emerald-50 w-12 h-12 rounded-2xl flex items-center justify-center mb-4">
                    <TrendingUp className="text-emerald-600" />
                  </div>
                  <p className="text-zinc-500 text-sm font-medium">Comissões Totais</p>
                  <h3 className="text-2xl font-bold mt-1">
                    R$ {collectors.reduce((acc, c) => acc + (c.total_commission || 0), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm">
                  <div className="bg-amber-50 w-12 h-12 rounded-2xl flex items-center justify-center mb-4">
                    <MapPin className="text-amber-600" />
                  </div>
                  <p className="text-zinc-500 text-sm font-medium">Visitas Realizadas</p>
                  <h3 className="text-2xl font-bold mt-1">
                    {collectors.reduce((acc, c) => acc + (c.visit_count || 0), 0)}
                  </h3>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-zinc-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-zinc-100 flex justify-between items-center">
                  <h3 className="font-bold text-lg">Performance por Cobrador</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-zinc-50 text-zinc-500 text-xs uppercase tracking-wider">
                        <th className="px-6 py-4 font-semibold">Cobrador</th>
                        <th className="px-6 py-4 font-semibold">Comissão (%)</th>
                        <th className="px-6 py-4 font-semibold">Visitas</th>
                        <th className="px-6 py-4 font-semibold">Total Cobrado</th>
                        <th className="px-6 py-4 font-semibold">Comissão Acumulada</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {collectors.map((collector) => (
                        <tr key={collector.id} className="hover:bg-zinc-50 transition-colors">
                          <td className="px-6 py-4 font-medium">{collector.name}</td>
                          <td className="px-6 py-4">{collector.commission_rate}%</td>
                          <td className="px-6 py-4">{collector.visit_count || 0}</td>
                          <td className="px-6 py-4">R$ {(collector.total_collected || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                          <td className="px-6 py-4 text-emerald-600 font-semibold">R$ {(collector.total_commission || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'collectors' && (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
              <div className="lg:col-span-1">
                <div className="bg-white p-8 rounded-3xl border border-zinc-200 shadow-sm sticky top-10">
                  <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                    <Plus className="text-indigo-600" />
                    Novo Cobrador
                  </h3>
                  <form onSubmit={handleAddCollector} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 mb-1">Nome Completo</label>
                      <input
                        type="text"
                        required
                        value={newCollector.name}
                        onChange={(e) => setNewCollector({ ...newCollector, name: e.target.value })}
                        className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all outline-none"
                        placeholder="Ex: João Silva"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 mb-1">Percentual de Comissão (%)</label>
                      <input
                        type="number"
                        step="0.1"
                        required
                        value={newCollector.commission_rate}
                        onChange={(e) => setNewCollector({ ...newCollector, commission_rate: parseFloat(e.target.value) })}
                        className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all outline-none"
                        placeholder="Ex: 10.5"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full bg-indigo-600 text-white py-3 rounded-xl font-semibold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
                    >
                      Cadastrar Cobrador
                    </button>
                  </form>
                </div>
              </div>
                      <div className="lg:col-span-2">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {collectors.map((collector) => (
                            <div key={collector.id} className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm flex items-center justify-between group">
                              <div>
                                <div className="flex items-center gap-2">
                                  <h4 className="font-bold text-lg">{collector.name}</h4>
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${collector.active ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                                    {collector.active ? 'Ativo' : 'Inativo'}
                                  </span>
                                </div>
                                <p className="text-zinc-500 text-sm">Comissão: {collector.commission_rate}%</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleEditCollectorClick(collector)}
                                  className="p-2 text-zinc-400 hover:text-indigo-600 transition-colors opacity-0 group-hover:opacity-100"
                                  title="Editar"
                                >
                                  <Edit2 size={18} />
                                </button>
                                <button
                                  onClick={() => handleDeleteCollector(collector.id)}
                                  className="p-2 text-zinc-400 hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                                  title="Excluir"
                                >
                                  <Trash2 size={18} />
                                </button>
                                <div className="bg-indigo-50 p-3 rounded-2xl">
                                  <Users className="text-indigo-600" size={24} />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
            </motion.div>
          )}

          {activeTab === 'negotiations' && (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="bg-white p-8 rounded-3xl border border-zinc-200 shadow-sm">
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                  <Handshake className="text-indigo-600" />
                  Lançar Nova Negociação
                </h3>
                <form onSubmit={handleAddNegotiation} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Cód. Cliente</label>
                    <input
                      type="text"
                      required
                      value={newNegotiation.client_code}
                      onChange={(e) => {
                        const code = e.target.value;
                        setNewNegotiation({ ...newNegotiation, client_code: code });
                        const foundClient = searchClientByCode(code);
                        if (foundClient) {
                          setNewNegotiation(prev => ({ ...prev, client_id: foundClient.id.toString(), client_name: foundClient.name }));
                        } else {
                          setNewNegotiation(prev => ({ ...prev, client_id: '', client_name: '' }));
                        }
                      }}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                      placeholder="Buscar por código do cliente"
                    />
                    {newNegotiation.client_code && !newNegotiation.client_name && (
                      <p className="text-red-500 text-sm mt-1">Cliente não encontrado.</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Nome do Cliente</label>
                    <select
                      required
                      value={newNegotiation.client_id}
                      onChange={(e) => {
                        const selectedClient = clients.find(c => c.id === parseInt(e.target.value));
                        setNewNegotiation({
                          ...newNegotiation,
                          client_id: e.target.value,
                          client_code: selectedClient ? selectedClient.code : '',
                          client_name: selectedClient ? selectedClient.name : ''
                        });
                      }}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                      disabled={!!newNegotiation.client_name}
                    >
                      <option value="">Selecione o Cliente</option>
                      {clients.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Cobrador</label>
                    <select
                      required
                      value={newNegotiation.collector_id}
                      onChange={(e) => setNewNegotiation({ ...newNegotiation, collector_id: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                    >
                      <option value="">Selecione...</option>
                      {collectors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Data</label>
                    <input
                      type="date"
                      required
                      value={newNegotiation.negotiation_date}
                      onChange={(e) => setNewNegotiation({ ...newNegotiation, negotiation_date: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Valor Pago no Ato</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={newNegotiation.paid_amount}
                      onChange={(e) => setNewNegotiation({ ...newNegotiation, paid_amount: parseFloat(e.target.value) })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Status</label>
                    <select
                      required
                      value={newNegotiation.status}
                      onChange={(e) => setNewNegotiation({ ...newNegotiation, status: e.target.value as any })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                    >
                      <option value="Negotiating">Negociando</option>
                      <option value="Paying Installments">Pagando Parcelas</option>
                      <option value="Settled">Quitando Débito</option>
                    </select>
                  </div>

                  {newNegotiation.status === 'Negotiating' && (
                    <>
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="space-y-1"
                      >
                        <label className="block text-sm font-medium text-zinc-700">Valor Total do Débito (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          required
                          value={newNegotiation.total_debt_amount}
                          onChange={(e) => setNewNegotiation({ ...newNegotiation, total_debt_amount: parseFloat(e.target.value) || 0 })}
                          className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                          placeholder="0,00"
                        />
                      </motion.div>
                      <div className="space-y-1">
                        <label className="block text-sm font-medium text-zinc-700">Valor Remanescente (R$)</label>
                        <input
                          type="text"
                          readOnly
                          value={`R$ ${(Math.max(0, (newNegotiation.total_debt_amount || 0) - (newNegotiation.paid_amount || 0))).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                          className="w-full px-4 py-3 rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500 outline-none cursor-not-allowed font-medium"
                        />
                      </div>
                    </>
                  )}


                  <div className="pt-6">
                    <button
                      type="submit"
                      className="w-full bg-indigo-600 text-white py-3 rounded-xl font-semibold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
                    >
                      Lançar Negociação
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-white rounded-3xl border border-zinc-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-zinc-100 flex justify-between items-center">
                  <h3 className="font-bold text-lg">Histórico de Negociações</h3>
                  <button 
                    onClick={handlePrintReport}
                    className="bg-indigo-50 text-indigo-600 px-4 py-2 rounded-xl text-sm font-medium hover:bg-indigo-100 transition-all"
                  >
                    <Printer size={18} className="inline-block mr-2" /> Imprimir Relatório
                  </button>
                </div>
                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 border-b border-zinc-100">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Filtrar por Cobrador</label>
                    <select
                      value={collectorFilter}
                      onChange={(e) => setCollectorFilter(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                    >
                      <option value="">Todos os Cobradores</option>
                      {collectors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Filtrar por Cód. Cliente</label>
                    <input
                      type="text"
                      value={clientCodeFilter}
                      onChange={(e) => setClientCodeFilter(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                      placeholder="Buscar por código do cliente"
                    />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-zinc-50 text-zinc-500 text-xs uppercase tracking-wider">
                        <th className="px-6 py-4 font-semibold">Data</th>
                        <th className="px-6 py-4 font-semibold">Cliente</th>
                        <th className="px-6 py-4 font-semibold">Cobrador</th>
                        <th className="px-6 py-4 font-semibold">Tipo</th>
                        <th className="px-6 py-4 font-semibold">Vlr. Débito</th>
                        <th className="px-6 py-4 font-semibold">Vlr. Pago</th>
                        <th className="px-6 py-4 font-semibold">Vlr. Restante</th>
                        <th className="px-6 py-4 font-semibold">Comissão</th>
                        <th className="px-6 py-4 font-semibold">Status</th>
                      </tr>
                    </thead>
                            <tbody className="divide-y divide-zinc-100">
                              {filteredNegotiations.length === 0 ? (
                                <tr>
                                  <td colSpan={10} className="px-6 py-4 text-center text-zinc-500">Nenhuma negociação encontrada.</td>
                                </tr>
                              ) : (
                                filteredNegotiations.map((neg) => (
                                  <tr key={neg.id} className="hover:bg-zinc-50 transition-colors">
                                    <td className="px-6 py-4 text-sm">{new Date(neg.negotiation_date).toLocaleDateString('pt-BR')}</td>
                                    <td className="px-6 py-4">
                                      <div className="font-medium">{neg.clients?.name || 'N/A'}</div>
                                      <div className="text-xs text-zinc-400">Cód: {neg.clients?.code || 'N/A'}</div>
                                    </td>
                                    <td className="px-6 py-4 text-sm">{neg.collectors?.name || 'N/A'}</td>
                                    <td className="px-6 py-4 text-sm">
                                      {neg.status === 'Settled' ? (
                                        <span className="bg-emerald-50 text-emerald-600 px-2 py-1 rounded-lg text-xs font-medium">Quitação</span>
                                      ) : neg.status === 'Paying Installments' ? (
                                        <span className="bg-amber-50 text-amber-600 px-2 py-1 rounded-lg text-xs font-medium">Parcela</span>
                                      ) : (
                                        <span className="bg-indigo-50 text-indigo-600 px-2 py-1 rounded-lg text-xs font-medium">Negociação</span>
                                      )}
                                    </td>
                                    <td className="px-6 py-4 text-sm text-right font-mono">
                                      {neg.status === 'Negotiating' ? (
                                        `R$ ${(neg.total_debt_amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                                      ) : '-'}
                                    </td>
                                    <td className="px-6 py-4 font-medium text-sm text-right font-mono text-emerald-600">
                                      R$ {(neg.paid_amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                    </td>
                                    <td className="px-6 py-4 text-sm text-right font-mono">
                                      {neg.status === 'Negotiating' ? (
                                        `R$ ${(neg.remaining_amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                                      ) : '-'}
                                    </td>
                                    <td className="px-6 py-4 text-emerald-600 font-semibold text-sm text-right font-mono">
                                      R$ {(neg.commission_amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                    </td>
                                    <td className="px-6 py-4">
                                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                                        neg.status === 'Settled' ? 'bg-emerald-50 text-emerald-600' :
                                        neg.status === 'Paying Installments' ? 'bg-amber-50 text-amber-600' :
                                        'bg-indigo-50 text-indigo-600'
                                      }`}>
                                        {neg.status === 'Settled' ? 'Quitado' :
                                         neg.status === 'Paying Installments' ? 'Parcelado' : 'Negociando'}
                                      </span>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          onClick={() => handleEditClick(neg)}
                                          className="text-indigo-600 hover:text-indigo-800 p-2 rounded-lg hover:bg-indigo-50 transition-colors"
                                          title="Editar"
                                        >
                                          <Edit2 size={18} />
                                        </button>
                                        <button
                                          onClick={() => handleDeleteNegotiation(neg.id)}
                                          className="text-red-600 hover:text-red-800 p-2 rounded-lg hover:bg-red-50 transition-colors"
                                          title="Excluir"
                                        >
                                          <Trash2 size={18} />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* Edit Negotiation Modal */}
          {isEditing && currentNegotiation && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[100]"
            >
              <motion.div
                initial={{ y: -50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -50, opacity: 0 }}
                className="bg-white p-8 rounded-3xl shadow-xl w-full max-w-3xl"
              >
                <h3 className="text-2xl font-bold mb-6 flex items-center gap-2">
                  <Edit2 className="text-indigo-600" />
                  Editar Negociação
                </h3>
                <form onSubmit={handleUpdateNegotiation} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Cód. Cliente</label>
                    <input
                      type="text"
                      required
                      value={currentNegotiation.client_code}
                      onChange={(e) => setCurrentNegotiation({ ...currentNegotiation, client_code: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-zinc-50 cursor-not-allowed"
                      readOnly
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Nome do Cliente</label>
                    <input
                      type="text"
                      required
                      value={currentNegotiation.client_name}
                      onChange={(e) => setCurrentNegotiation({ ...currentNegotiation, client_name: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-zinc-50 cursor-not-allowed"
                      readOnly
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Cobrador</label>
                    <select
                      required
                      value={currentNegotiation.collector_id}
                      onChange={(e) => setCurrentNegotiation({ ...currentNegotiation, collector_id: parseInt(e.target.value) })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                    >
                      <option value="">Selecione...</option>
                      {collectors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Data</label>
                    <input
                      type="date"
                      required
                      value={currentNegotiation.negotiation_date}
                      onChange={(e) => setCurrentNegotiation({ ...currentNegotiation, negotiation_date: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Valor Pago no Ato</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={currentNegotiation.paid_amount}
                      onChange={(e) => setCurrentNegotiation({ ...currentNegotiation, paid_amount: parseFloat(e.target.value) || 0 })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Status</label>
                    <select
                      required
                      value={currentNegotiation.status}
                      onChange={(e) => setCurrentNegotiation({ ...currentNegotiation, status: e.target.value as any })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                    >
                      <option value="Negotiating">Negociando</option>
                      <option value="Paying Installments">Pagando Parcelas</option>
                      <option value="Settled">Quitando Débito</option>
                    </select>
                  </div>

                  {currentNegotiation.status === 'Negotiating' && (
                    <>
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="space-y-1"
                      >
                        <label className="block text-sm font-medium text-zinc-700">Valor Total do Débito (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          required
                          value={currentNegotiation.total_debt_amount}
                          onChange={(e) => setCurrentNegotiation({ ...currentNegotiation, total_debt_amount: parseFloat(e.target.value) || 0 })}
                          className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                          placeholder="0,00"
                        />
                      </motion.div>
                      <div className="space-y-1">
                        <label className="block text-sm font-medium text-zinc-700">Valor Remanescente (R$)</label>
                        <input
                          type="text"
                          readOnly
                          value={`R$ ${(Math.max(0, (currentNegotiation.total_debt_amount || 0) - (currentNegotiation.paid_amount || 0))).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                          className="w-full px-4 py-3 rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500 outline-none cursor-not-allowed font-medium"
                        />
                      </div>
                    </>
                  )}

                  <div className="flex items-center gap-2 pt-8">
                    <input
                      type="checkbox"
                      id="edit-downpayment"
                      checked={currentNegotiation.paid_amount > 0}
                      readOnly
                      className="w-5 h-5 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500 cursor-not-allowed"
                    />
                    <label htmlFor="edit-downpayment" className="text-sm font-medium text-zinc-700">Com Entrada?</label>
                  </div>
                  <div className="col-span-2 flex justify-end gap-4 mt-6">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-6 py-3 rounded-xl font-semibold text-zinc-700 hover:bg-zinc-100 transition-all"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-3 rounded-xl font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
                    >
                      Salvar Alterações
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}

          {activeTab === 'schedules' && (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
              <div className="lg:col-span-1">
                <div className="bg-white p-8 rounded-3xl border border-zinc-200 shadow-sm sticky top-10">
                  <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                    <Calendar className="text-indigo-600" />
                    Agendar Visita
                  </h3>
                  <form onSubmit={handleAddSchedule} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 mb-1">Cobrador Responsável</label>
                      <select
                        required
                        value={newSchedule.collector_id}
                        onChange={(e) => setNewSchedule({ ...newSchedule, collector_id: e.target.value })}
                        className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                      >
                        <option value="">Selecione...</option>
                        {collectors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 mb-1">Cliente Inadimplente</label>
                      <select
                        required
                        value={newSchedule.client_id}
                        onChange={(e) => setNewSchedule({ ...newSchedule, client_id: e.target.value })}
                        className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                      >
                        <option value="">Selecione...</option>
                        {clients.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 mb-1">Data da Visita</label>
                      <input
                        type="date"
                        required
                        value={newSchedule.scheduled_date}
                        onChange={(e) => setNewSchedule({ ...newSchedule, scheduled_date: e.target.value })}
                        className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 mb-1">Descrição/Observação</label>
                      <textarea
                        value={newSchedule.description}
                        onChange={(e) => setNewSchedule({ ...newSchedule, description: e.target.value })}
                        className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none h-24 resize-none"
                        placeholder="Motivo da visita..."
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full bg-indigo-600 text-white py-3 rounded-xl font-semibold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
                    >
                      Agendar Visita
                    </button>
                  </form>
                </div>
              </div>

              <div className="lg:col-span-2 space-y-4">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-bold text-lg">Visitas Pendentes</h3>
                  <button 
                    onClick={handlePrintSchedulesReport}
                    className="bg-indigo-50 text-indigo-600 px-4 py-2 rounded-xl text-sm font-medium hover:bg-indigo-100 transition-all"
                  >
                    <Printer size={18} className="inline-block mr-2" /> Imprimir Agendamentos do Dia
                  </button>
                </div>
                {schedules.length === 0 ? (
                  <div className="bg-white p-10 rounded-3xl border border-dashed border-zinc-300 text-center text-zinc-500">
                    Nenhuma visita agendada no momento.
                  </div>
                ) : (
                  schedules.map((schedule) => (
                        <div key={schedule.id} className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm flex items-center justify-between group hover:border-indigo-200 transition-all">
                          <div className="flex gap-4">
                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                              schedule.scheduled_date === new Date().toISOString().split('T')[0] 
                                ? 'bg-amber-100 text-amber-600' 
                                : 'bg-zinc-100 text-zinc-600'
                            }`}>
                              <Calendar size={24} />
                            </div>
                            <div>
                              <h4 className="font-bold flex items-center gap-2">
                                {schedule.clients?.name || 'N/A'}
                                {schedule.scheduled_date === new Date().toISOString().split('T')[0] && (
                                  <span className="bg-amber-100 text-amber-700 text-[10px] uppercase px-2 py-0.5 rounded-full font-bold animate-pulse">Hoje</span>
                                )}
                              </h4>
                              <p className="text-zinc-500 text-sm">Cobrador: {schedule.collectors?.name || 'N/A'}</p>
                              <p className="text-zinc-400 text-xs mt-1 italic">"{schedule.description}"</p>
                            </div>
                          </div>
                          <div className="text-right flex flex-col items-end gap-2">
                            <span className="text-sm font-medium text-zinc-900">{new Date(schedule.scheduled_date).toLocaleDateString('pt-BR')}</span>
                            <div className="flex gap-2">
                              <button 
                                onClick={() => handleEditScheduleClick(schedule)}
                                className="opacity-0 group-hover:opacity-100 text-blue-600 hover:text-blue-800 p-2 rounded-lg hover:bg-blue-50 transition-colors"
                                title="Editar Agendamento"
                              >
                                <Edit2 size={20} />
                              </button>
                              <button 
                                onClick={() => handleDeleteSchedule(schedule.id)}
                                className="opacity-0 group-hover:opacity-100 text-red-600 hover:text-red-800 p-2 rounded-lg hover:bg-red-50 transition-colors"
                                title="Excluir Agendamento"
                              >
                                <Trash2 size={20} />
                              </button>

                              <button 
                                onClick={() => completeSchedule(schedule.id)}
                                className="opacity-0 group-hover:opacity-100 bg-emerald-50 text-emerald-600 p-2 rounded-xl hover:bg-emerald-100 transition-all"
                                title="Marcar como Concluída"
                              >
                                <CheckCircle2 size={20} />
                              </button>
                            </div>
                          </div>
                        </div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'clients' && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="bg-white p-8 rounded-3xl border border-zinc-200 shadow-sm">
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                  <Plus className="text-indigo-600" />
                  Cadastrar Novo Cliente
                </h3>
                <form onSubmit={handleAddClient} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Código do Cliente</label>
                    <input
                      type="text"
                      required
                      value={newClient.code}
                      onChange={(e) => setNewClient({ ...newClient, code: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                      placeholder="Ex: CLI001"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Nome do Cliente</label>
                    <input
                      type="text"
                      required
                      value={newClient.name}
                      onChange={(e) => setNewClient({ ...newClient, name: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                      placeholder="Ex: Maria da Silva"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Endereço</label>
                    <input
                      type="text"
                      value={newClient.address}
                      onChange={(e) => setNewClient({ ...newClient, address: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                      placeholder="Ex: Rua Principal, 123, Centro"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Telefone</label>
                    <input
                      type="text"
                      value={newClient.phone}
                      onChange={(e) => setNewClient({ ...newClient, phone: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                      placeholder="Ex: (99) 99999-9999"
                    />
                  </div>
                  <div className="md:col-span-2 pt-4">
                    <button
                      type="submit"
                      className="w-full bg-indigo-600 text-white py-3 rounded-xl font-semibold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
                    >
                      Cadastrar Cliente
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-white rounded-3xl border border-zinc-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-zinc-100">
                  <h3 className="font-bold text-lg">Clientes Cadastrados</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-zinc-50 text-zinc-500 text-xs uppercase tracking-wider">
                        <th className="px-6 py-4 font-semibold">Código</th>
                        <th className="px-6 py-4 font-semibold">Nome</th>
                        <th className="px-6 py-4 font-semibold">Endereço</th>
                        <th className="px-6 py-4 font-semibold">Telefone</th>
                        <th className="px-6 py-4 font-semibold text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {clients.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-6 py-4 text-center text-zinc-500">Nenhum cliente cadastrado.</td>
                        </tr>
                      ) : (
                        clients.map((client) => (
                          <tr key={client.id} className="hover:bg-zinc-50 transition-colors">
                            <td className="px-6 py-4 font-medium">{client.code}</td>
                            <td className="px-6 py-4">{client.name}</td>
                            <td className="px-6 py-4 text-sm text-zinc-500">{client.address || '-'}</td>
                            <td className="px-6 py-4 text-sm text-zinc-500">{client.phone || '-'}</td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleEditClientClick(client)}
                                  className="text-blue-600 hover:text-blue-800 p-2 rounded-lg hover:bg-blue-50 transition-colors"
                                  title="Editar Cliente"
                                >
                                  <Edit2 size={18} />
                                </button>
                                <button
                                  onClick={() => handleDeleteClient(client.id)}
                                  className="text-red-600 hover:text-red-800 p-2 rounded-lg hover:bg-red-50 transition-colors"
                                  title="Excluir Cliente"
                                >
                                  <Trash2 size={18} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* Edit Client Modal */}
          {isEditingClient && currentClient && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-zinc-900 bg-opacity-50 flex items-center justify-center p-4 z-50"
            >
              <div className="bg-white p-8 rounded-3xl shadow-xl w-full max-w-lg">
                <h3 className="text-xl font-bold mb-6">Editar Cliente</h3>
                <form onSubmit={handleUpdateClient} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Código do Cliente</label>
                    <input
                      type="text"
                      required
                      value={currentClient.code}
                      onChange={(e) => setCurrentClient({ ...currentClient, code: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Nome do Cliente</label>
                    <input
                      type="text"
                      required
                      value={currentClient.name}
                      onChange={(e) => setCurrentClient({ ...currentClient, name: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Endereço</label>
                    <input
                      type="text"
                      value={currentClient.address}
                      onChange={(e) => setCurrentClient({ ...currentClient, address: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Telefone</label>
                    <input
                      type="text"
                      value={currentClient.phone}
                      onChange={(e) => setCurrentClient({ ...currentClient, phone: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div className="md:col-span-2 flex justify-end gap-4 pt-4">
                    <button
                      type="button"
                      onClick={() => setIsEditingClient(false)}
                      className="px-6 py-3 rounded-xl border border-zinc-300 text-zinc-700 font-semibold hover:bg-zinc-50 transition-all"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-3 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
                    >
                      Salvar Alterações
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          )}

          {/* Edit Schedule Modal */}
          {isEditingSchedule && currentSchedule && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[100]"
            >
              <motion.div
                initial={{ y: -50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -50, opacity: 0 }}
                className="bg-white p-8 rounded-3xl shadow-xl w-full max-w-xl"
              >
                <h3 className="text-2xl font-bold mb-6 flex items-center gap-2">
                  <Edit2 className="text-indigo-600" />
                  Editar Agendamento
                </h3>
                <form onSubmit={handleUpdateSchedule} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Cobrador Responsável</label>
                    <select
                      required
                      value={currentSchedule.collector_id}
                      onChange={(e) => setCurrentSchedule({ ...currentSchedule, collector_id: e.target.value as any })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                    >
                      <option value="">Selecione...</option>
                      {collectors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Cliente Inadimplente</label>
                    <select
                      required
                      value={currentSchedule.client_id}
                      onChange={(e) => setCurrentSchedule({ ...currentSchedule, client_id: e.target.value as any })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                    >
                      <option value="">Selecione...</option>
                      {clients.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Data da Visita</label>
                    <input
                      type="date"
                      required
                      value={currentSchedule.scheduled_date}
                      onChange={(e) => setCurrentSchedule({ ...currentSchedule, scheduled_date: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Descrição/Observação</label>
                    <textarea
                      value={currentSchedule.description}
                      onChange={(e) => setCurrentSchedule({ ...currentSchedule, description: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none h-24 resize-none"
                      placeholder="Motivo da visita..."
                    />
                  </div>
                  <div className="flex justify-end gap-4 mt-6">
                    <button
                      type="button"
                      onClick={() => setIsEditingSchedule(false)}
                      className="px-6 py-3 rounded-xl font-semibold text-zinc-700 hover:bg-zinc-100 transition-all"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-3 rounded-xl font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
                    >
                      Salvar Alterações
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
          {/* Edit Collector Modal */}
          {isEditingCollector && currentCollector && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[100]"
            >
              <motion.div
                initial={{ y: -50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -50, opacity: 0 }}
                className="bg-white p-8 rounded-3xl shadow-xl w-full max-w-md"
              >
                <h3 className="text-2xl font-bold mb-6 flex items-center gap-2">
                  <Edit2 className="text-indigo-600" />
                  Editar Cobrador
                </h3>
                <form onSubmit={handleUpdateCollector} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Nome Completo</label>
                    <input
                      type="text"
                      required
                      value={currentCollector.name}
                      onChange={(e) => setCurrentCollector({ ...currentCollector, name: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 mb-1">Percentual de Comissão (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={currentCollector.commission_rate}
                      onChange={(e) => setCurrentCollector({ ...currentCollector, commission_rate: parseFloat(e.target.value) })}
                      className="w-full px-4 py-3 rounded-xl border border-zinc-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2 py-2">
                    <input
                      type="checkbox"
                      id="edit-collector-active"
                      checked={currentCollector.active}
                      onChange={(e) => setCurrentCollector({ ...currentCollector, active: e.target.checked })}
                      className="w-5 h-5 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <label htmlFor="edit-collector-active" className="text-sm font-medium text-zinc-700">Ativo?</label>
                  </div>
                  <div className="flex justify-end gap-4 mt-6">
                    <button
                      type="button"
                      onClick={() => setIsEditingCollector(false)}
                      className="px-6 py-3 rounded-xl font-semibold text-zinc-700 hover:bg-zinc-100 transition-all"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-3 rounded-xl font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
                    >
                      Salvar Alterações
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}

          {activeTab === 'settings' && showSettings && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <div className="bg-white p-8 rounded-3xl border border-zinc-200 shadow-sm">
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                  <Settings className="text-indigo-600" />
                  Alterar Senha
                </h3>
                <SettingsScreen />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
