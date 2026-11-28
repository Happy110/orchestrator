import client from './client'

export interface CpuMetrics {
  percent: number
  count_logical: number
  count_physical: number
}

export interface MemoryMetrics {
  total_gb: number
  used_gb: number
  available_gb: number
  percent: number
}

export interface SwapMetrics {
  total_gb: number
  used_gb: number
  percent: number
}

export interface DiskMetrics {
  total_gb: number
  used_gb: number
  free_gb: number
  percent: number
  error?: string
}

export interface NetworkMetrics {
  bytes_sent_mb: number
  bytes_recv_mb: number
  packets_sent: number
  packets_recv: number
  error?: string
}

export interface ProcessInfo {
  pid: number
  name: string
  cpu_percent: number
  memory_percent: number
  status: string
}

export interface InfraMetrics {
  cpu: CpuMetrics
  memory: MemoryMetrics
  swap: SwapMetrics
  disk: DiskMetrics
  network: NetworkMetrics
  top_processes: ProcessInfo[]
  boot_time: string | null
  error?: string
}

export const monitoringApi = {
  getMetrics: () => client.get<InfraMetrics>('/monitoring').then(r => r.data),
}
