import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import logoUrl from "@/assets/nutrimilho-logo.png";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckCircle2,
  AlertTriangle,
  ClipboardList,
  Activity,
  Plus,
  Trash2,
  Magnet as MagnetIcon,
  Settings2,
  FileText,
  FileSpreadsheet,
} from "lucide-react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { exportRecordsToExcel, exportRecordsToPdf } from "@/lib/exporters";
import {
  createCleaningRecord,
  createMagnet,
  deleteCleaningRecord,
  deleteMagnet as deleteMagnetFn,
  getDashboardData,
  type CleaningRecord,
  type Magnet,
  type Shift,
} from "@/lib/dashboard-server";

type Equipment = string;

const SHIFTS: Shift[] = ["A", "B", "C"];

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function Dashboard() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => getDashboardData(),
  });
  const records = data?.records ?? [];
  const magnets = data?.magnets ?? [];
  const [equipmentFilter, setEquipmentFilter] = useState<"all" | Equipment>("all");
  const [open, setOpen] = useState(false);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["dashboard"] });

  const addRecordMutation = useMutation({
    mutationFn: (rec: Omit<CleaningRecord, "id">) => createCleaningRecord({ data: rec }),
    onSuccess: (_result, rec) => {
      invalidate();
      toast.success("Registro adicionado", {
        description: `${rec.equipment} • Turno ${rec.shift} • ${formatDate(rec.date)}`,
      });
    },
    onError: () => toast.error("Falha ao salvar registro"),
  });

  const deleteRecordMutation = useMutation({
    mutationFn: (id: string) => deleteCleaningRecord({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast("Registro removido");
    },
    onError: () => toast.error("Falha ao remover registro"),
  });

  const addMagnetMutation = useMutation({
    mutationFn: (vars: { name: string; location?: string }) => createMagnet({ data: vars }),
    onSuccess: (_result, vars) => {
      invalidate();
      toast.success("Imã cadastrado", { description: vars.name });
    },
    onError: (error: Error) => {
      toast.error(
        error.message.includes("DUPLICATE_MAGNET") ? "Imã já cadastrado" : "Falha ao cadastrar imã",
      );
    },
  });

  const deleteMagnetMutation = useMutation({
    mutationFn: (id: string) => deleteMagnetFn({ data: { id } }),
    onSuccess: () => {
      invalidate();
      toast("Imã removido");
    },
    onError: (error: Error) => {
      if (error.message.includes("MAGNET_IN_USE")) {
        toast.error("Não é possível excluir", {
          description: "Existem registros vinculados a este imã.",
        });
      } else {
        toast.error("Falha ao remover imã");
      }
    },
  });

  const equipmentNames = useMemo(() => magnets.map((m) => m.name), [magnets]);

  const filtered = useMemo(
    () =>
      equipmentFilter === "all" ? records : records.filter((r) => r.equipment === equipmentFilter),
    [records, equipmentFilter],
  );

  const total = filtered.length;
  const conforming = filtered.filter((r) => r.conformity === "C").length;
  const nonConforming = total - conforming;
  const conformityRate = total > 0 ? (conforming / total) * 100 : 0;

  // expected: N imãs * 3 turnos por dia. Filtered scope applies.
  const expectedPerDay =
    equipmentFilter === "all" ? Math.max(magnets.length, 1) * SHIFTS.length : SHIFTS.length;
  const distinctDays = new Set(filtered.map((r) => r.date)).size || 1;
  const adherence = total > 0 ? Math.min(100, (total / (expectedPerDay * distinctDays)) * 100) : 0;

  const byEquipment = useMemo(() => {
    return equipmentNames.map((eq) => {
      const subset = records.filter((r) => r.equipment === eq);
      const c = subset.filter((r) => r.conformity === "C").length;
      const nc = subset.length - c;
      return { equipment: eq, Conforme: c, "Não conforme": nc };
    });
  }, [records, equipmentNames]);

  const byShift = useMemo(() => {
    return SHIFTS.map((sh) => {
      const subset = filtered.filter((r) => r.shift === sh);
      return { shift: `Turno ${sh}`, registros: subset.length };
    });
  }, [filtered]);

  const trend = useMemo(() => {
    const days = Array.from(new Set(filtered.map((r) => r.date))).sort();
    return days.map((d) => {
      const subset = filtered.filter((r) => r.date === d);
      const c = subset.filter((r) => r.conformity === "C").length;
      const rate = subset.length ? (c / subset.length) * 100 : 0;
      return { date: formatDate(d).slice(0, 5), Conformidade: Number(rate.toFixed(1)) };
    });
  }, [filtered]);

  const conformityPie = [
    { name: "Conforme", value: conforming },
    { name: "Não conforme", value: nonConforming },
  ];

  const handleAdd = (rec: Omit<CleaningRecord, "id">) => {
    addRecordMutation.mutate(rec);
  };

  const handleDelete = (id: string) => {
    deleteRecordMutation.mutate(id);
  };

  const handleAddMagnet = (name: string, location?: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (magnets.some((m) => m.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error("Imã já cadastrado");
      return;
    }
    addMagnetMutation.mutate({ name: trimmed, location: location?.trim() || undefined });
  };

  const handleDeleteMagnet = (id: string) => {
    const m = magnets.find((x) => x.id === id);
    if (!m) return;
    const inUse = records.some((r) => r.equipment === m.name);
    if (inUse) {
      toast.error("Não é possível excluir", {
        description: "Existem registros vinculados a este imã.",
      });
      return;
    }
    deleteMagnetMutation.mutate(id);
  };

  const recent = [...filtered]
    .sort((a, b) =>
      a.date === b.date ? a.time.localeCompare(b.time) : b.date.localeCompare(a.date),
    )
    .slice(0, 12);

  const exportKpis = {
    total,
    conforming,
    nonConforming,
    conformityRate,
    adherence,
    scope: equipmentFilter === "all" ? "Todos os equipamentos" : equipmentFilter,
  };

  const sortedForExport = [...filtered].sort((a, b) =>
    a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date),
  );

  const handleExportPdf = async () => {
    if (filtered.length === 0) {
      toast.error("Nada para exportar", { description: "Não há registros no escopo atual." });
      return;
    }
    try {
      await exportRecordsToPdf(sortedForExport, exportKpis, logoUrl);
      toast.success("PDF gerado");
    } catch {
      toast.error("Falha ao gerar PDF");
    }
  };

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      toast.error("Nada para exportar", { description: "Não há registros no escopo atual." });
      return;
    }
    try {
      exportRecordsToExcel(sortedForExport, exportKpis);
      toast.success("Excel gerado");
    } catch {
      toast.error("Falha ao gerar Excel");
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Toaster richColors position="top-right" />
      {/* Top brand bar */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <img src={logoUrl} alt="Nutrimilho" className="h-8 w-auto sm:h-10" />
            <div className="hidden sm:block border-l border-border pl-4">
              <h1 className="text-base font-semibold leading-tight text-foreground">
                Controle de Limpeza — Gaveta de Resíduos do Imã
              </h1>
              <p className="text-xs text-muted-foreground">
                FOR-RQ-001.03 • Rev. 00 • 1x por turno
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" className="gap-2" onClick={handleExportPdf}>
              <FileText className="h-4 w-4" />
              <span className="hidden sm:inline">PDF</span>
            </Button>
            <Button variant="outline" size="sm" className="gap-2" onClick={handleExportExcel}>
              <FileSpreadsheet className="h-4 w-4" />
              <span className="hidden sm:inline">Excel</span>
            </Button>
            <ManageMagnetsDialog
              magnets={magnets}
              onAdd={handleAddMagnet}
              onDelete={handleDeleteMagnet}
              compact
            />
            <NewRecordDialog
              open={open}
              onOpenChange={setOpen}
              onAdd={handleAdd}
              equipments={equipmentNames}
              compact
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Filter tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              Indicadores de Qualidade
            </h2>
            <p className="text-sm text-muted-foreground">
              Monitoramento de conformidade dos registros de limpeza por equipamento e turno.
            </p>
          </div>
          {equipmentNames.length > 0 && (
            <Tabs
              value={equipmentFilter}
              onValueChange={(v) => setEquipmentFilter(v as typeof equipmentFilter)}
            >
              <TabsList className="flex-wrap h-auto">
                <TabsTrigger value="all">Todos</TabsTrigger>
                {equipmentNames.map((eq) => (
                  <TabsTrigger key={eq} value={eq}>
                    {eq}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
        </div>

        {/* KPIs */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            icon={<ClipboardList className="h-5 w-5" />}
            label="Registros"
            value={total.toString()}
            hint={`${distinctDays} dia(s) monitorados`}
            tone="brand"
          />
          <KpiCard
            icon={<CheckCircle2 className="h-5 w-5" />}
            label="Conformidade"
            value={`${conformityRate.toFixed(1)}%`}
            hint={`${conforming} conformes`}
            tone="green"
          />
          <KpiCard
            icon={<AlertTriangle className="h-5 w-5" />}
            label="Não conformes"
            value={nonConforming.toString()}
            hint="Requerem ação corretiva"
            tone="red"
          />
          <KpiCard
            icon={<Activity className="h-5 w-5" />}
            label="Aderência"
            value={`${adherence.toFixed(0)}%`}
            hint={`Esperado: ${expectedPerDay}/dia`}
            tone="gold"
          />
        </section>

        {/* Charts */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2 shadow-[var(--shadow-card)]">
            <CardHeader>
              <CardTitle>Registros por equipamento</CardTitle>
              <CardDescription>Conformes vs não conformes (período total).</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byEquipment} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="equipment" stroke="var(--color-muted-foreground)" fontSize={12} />
                  <YAxis
                    stroke="var(--color-muted-foreground)"
                    fontSize={12}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Conforme" fill="var(--brand-green)" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Não conforme" fill="var(--brand-red)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="shadow-[var(--shadow-card)]">
            <CardHeader>
              <CardTitle>Conformidade geral</CardTitle>
              <CardDescription>Distribuição C / NC.</CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Pie
                    data={conformityPie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={90}
                    paddingAngle={2}
                  >
                    <Cell fill="var(--brand-green)" />
                    <Cell fill="var(--brand-red)" />
                  </Pie>
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </section>

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2 shadow-[var(--shadow-card)]">
            <CardHeader>
              <CardTitle>Tendência de conformidade</CardTitle>
              <CardDescription>% de conformidade por dia.</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="date" stroke="var(--color-muted-foreground)" fontSize={12} />
                  <YAxis
                    domain={[0, 100]}
                    stroke="var(--color-muted-foreground)"
                    fontSize={12}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    formatter={(v: number) => `${v}%`}
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Conformidade"
                    stroke="var(--brand-green)"
                    strokeWidth={3}
                    dot={{ r: 4, fill: "var(--brand-gold)" }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="shadow-[var(--shadow-card)]">
            <CardHeader>
              <CardTitle>Registros por turno</CardTitle>
              <CardDescription>Volume monitorado por turno.</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byShift}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="shift" stroke="var(--color-muted-foreground)" fontSize={12} />
                  <YAxis
                    stroke="var(--color-muted-foreground)"
                    fontSize={12}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="registros" fill="var(--brand-gold)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </section>

        {/* Magnets management section */}
        <Card className="shadow-[var(--shadow-card)]">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div className="flex items-center gap-2">
              <MagnetIcon className="h-5 w-5 text-[color:var(--brand-red)]" />
              <div>
                <CardTitle>Imãs cadastrados</CardTitle>
                <CardDescription>Equipamentos monitorados ({magnets.length}).</CardDescription>
              </div>
            </div>
            <ManageMagnetsDialog
              magnets={magnets}
              onAdd={handleAddMagnet}
              onDelete={handleDeleteMagnet}
              compact
            />
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Localização</TableHead>
                    <TableHead>Registros</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {magnets.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">
                        Nenhum imã cadastrado. Clique em "Gerenciar imãs" para começar.
                      </TableCell>
                    </TableRow>
                  )}
                  {magnets.map((m) => {
                    const count = records.filter((r) => r.equipment === m.name).length;
                    return (
                      <TableRow key={m.id}>
                        <TableCell className="font-medium">{m.name}</TableCell>
                        <TableCell className="text-muted-foreground">{m.location ?? "—"}</TableCell>
                        <TableCell>{count}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleDeleteMagnet(m.id)}
                            aria-label="Excluir imã"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* Recent table */}
        <Card className="shadow-[var(--shadow-card)]">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle>Registros recentes</CardTitle>
              <CardDescription>Últimos lançamentos de limpeza.</CardDescription>
            </div>
            <NewRecordDialog
              open={open}
              onOpenChange={setOpen}
              onAdd={handleAdd}
              equipments={equipmentNames}
              compact
            />
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Turno</TableHead>
                    <TableHead>Hora</TableHead>
                    <TableHead>Equipamento</TableHead>
                    <TableHead>Resp. limpeza</TableHead>
                    <TableHead>C/NC</TableHead>
                    <TableHead>Resp. monitoramento</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recent.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">
                        Nenhum registro encontrado.
                      </TableCell>
                    </TableRow>
                  )}
                  {recent.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{formatDate(r.date)}</TableCell>
                      <TableCell>{r.shift}</TableCell>
                      <TableCell>{r.time}</TableCell>
                      <TableCell className="font-medium">{r.equipment}</TableCell>
                      <TableCell>{r.responsibleCleaning}</TableCell>
                      <TableCell>
                        {r.conformity === "C" ? (
                          <Badge className="bg-[color:var(--brand-green)] text-primary-foreground hover:bg-[color:var(--brand-green)]">
                            Conforme
                          </Badge>
                        ) : (
                          <Badge variant="destructive">Não conforme</Badge>
                        )}
                      </TableCell>
                      <TableCell>{r.responsibleMonitoring}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleDelete(r.id)}
                          aria-label="Excluir"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <footer className="pt-2 text-center text-xs text-muted-foreground">
          © 2026 Nutrimilho - (Novaes Tech) | Todos os direitos reservados
        </footer>
      </main>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone: "brand" | "green" | "red" | "gold";
}) {
  const toneClass: Record<typeof tone, string> = {
    brand: "bg-[color:var(--brand-red)]/10 text-[color:var(--brand-red)]",
    green: "bg-[color:var(--brand-green)]/15 text-[color:var(--brand-green)]",
    red: "bg-destructive/10 text-destructive",
    gold: "bg-[color:var(--brand-gold)]/25 text-[color:oklch(0.45_0.1_70)]",
  };
  return (
    <Card className="shadow-[var(--shadow-card)]">
      <CardContent className="flex items-start justify-between gap-4 pt-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${toneClass[tone]}`}>
          {icon}
        </div>
      </CardContent>
    </Card>
  );
}

function NewRecordDialog({
  open,
  onOpenChange,
  onAdd,
  equipments,
  compact,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onAdd: (rec: Omit<CleaningRecord, "id">) => void;
  equipments: string[];
  compact?: boolean;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [shift, setShift] = useState<Shift>("A");
  const [time, setTime] = useState("06:50");
  const [equipment, setEquipment] = useState<Equipment>(equipments[0] ?? "");
  const [responsibleCleaning, setRC] = useState("");
  const [conformity, setConformity] = useState<Conformity>("C");
  const [responsibleMonitoring, setRM] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!equipments.includes(equipment) && equipments[0]) {
      setEquipment(equipments[0]);
    }
  }, [equipments, equipment]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipment) {
      toast.error("Cadastre ao menos um imã antes de registrar.");
      return;
    }
    if (!responsibleCleaning.trim() || !responsibleMonitoring.trim()) {
      toast.error("Preencha os responsáveis.");
      return;
    }
    onAdd({
      date,
      shift,
      time,
      equipment,
      responsibleCleaning,
      conformity,
      responsibleMonitoring,
      note: note.trim() || undefined,
    });
    onOpenChange(false);
    setRC("");
    setRM("");
    setNote("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button
          size={compact ? "sm" : "default"}
          className="gap-2"
          disabled={equipments.length === 0}
        >
          <Plus className="h-4 w-4" />
          Novo registro
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Novo registro de limpeza</DialogTitle>
          <DialogDescription>
            Gaveta de resíduos do imã — 1x por turno (cada final de turno).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="date">Data</Label>
            <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="time">Hora</Label>
            <Input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Equipamento</Label>
            <Select value={equipment} onValueChange={(v) => setEquipment(v as Equipment)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {equipments.map((e) => (
                  <SelectItem key={e} value={e}>
                    {e}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Turno</Label>
            <Select value={shift} onValueChange={(v) => setShift(v as Shift)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SHIFTS.map((s) => (
                  <SelectItem key={s} value={s}>
                    Turno {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="rc">Responsável pela limpeza</Label>
            <Input
              id="rc"
              value={responsibleCleaning}
              onChange={(e) => setRC(e.target.value)}
              placeholder="Nome do operador"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Conformidade</Label>
            <Select value={conformity} onValueChange={(v) => setConformity(v as Conformity)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="C">Conforme</SelectItem>
                <SelectItem value="NC">Não conforme</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rm">Resp. monitoramento</Label>
            <Input
              id="rm"
              value={responsibleMonitoring}
              onChange={(e) => setRM(e.target.value)}
              placeholder="Qualidade"
            />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="note">Observações (opcional)</Label>
            <Input
              id="note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex.: resíduo excessivo, ação corretiva..."
            />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit">Salvar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManageMagnetsDialog({
  magnets,
  onAdd,
  onDelete,
  compact,
}: {
  magnets: Magnet[];
  onAdd: (name: string, location?: string) => void;
  onDelete: (id: string) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Informe o nome do imã.");
      return;
    }
    onAdd(name, location);
    setName("");
    setLocation("");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size={compact ? "sm" : "default"} variant="outline" className="gap-2">
          <Settings2 className="h-4 w-4" />
          Gerenciar imãs
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Cadastro de imãs</DialogTitle>
          <DialogDescription>
            Equipamentos com gaveta de resíduos do imã monitorados pela qualidade.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <div className="space-y-1.5">
            <Label htmlFor="mname">Nome / identificação</Label>
            <Input
              id="mname"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: DHZ 6"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mloc">Localização (opcional)</Label>
            <Input
              id="mloc"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ex.: Silo de milho"
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full gap-2">
              <Plus className="h-4 w-4" />
              Adicionar
            </Button>
          </div>
        </form>

        <div className="mt-2 max-h-72 overflow-y-auto rounded-md border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Localização</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {magnets.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground">
                    Nenhum imã cadastrado.
                  </TableCell>
                </TableRow>
              )}
              {magnets.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-medium">{m.name}</TableCell>
                  <TableCell className="text-muted-foreground">{m.location ?? "—"}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => onDelete(m.id)}
                      aria-label="Excluir imã"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
