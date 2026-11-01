import type { HandRecord } from '../history'
import type { TrainingProgress } from '../training'

export interface Database {
  public: {
    Tables: {
      hand_history: {
        Row: {
          user_id: string
          hand_id: string
          record: HandRecord
          completed_at: number
          created_at: string
        }
        Insert: {
          user_id: string
          hand_id: string
          record: HandRecord
          completed_at: number
          created_at?: string
        }
        Update: {
          user_id?: string
          hand_id?: string
          record?: HandRecord
          completed_at?: number
          created_at?: string
        }
        Relationships: []
      }
      training_progress: {
        Row: {
          user_id: string
          progress: TrainingProgress
          client_updated_at: number
          created_at: string
        }
        Insert: {
          user_id: string
          progress: TrainingProgress
          client_updated_at: number
          created_at?: string
        }
        Update: {
          user_id?: string
          progress?: TrainingProgress
          client_updated_at?: number
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
