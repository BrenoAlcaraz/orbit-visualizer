export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      catalog_items: {
        Row: {
          aliases: string[]
          description: string | null
          domain: string
          equivalent_of: string | null
          id: string
          kind: string
          layer: string
          monthly_cost: number | null
          name: string
          next_action: string | null
          notes: string | null
          owner: string | null
          status: Database["public"]["Enums"]["maturity_status"]
          tax_category: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          description?: string | null
          domain: string
          equivalent_of?: string | null
          id: string
          kind: string
          layer: string
          monthly_cost?: number | null
          name: string
          next_action?: string | null
          notes?: string | null
          owner?: string | null
          status?: Database["public"]["Enums"]["maturity_status"]
          tax_category?: string | null
          updated_at?: string
        }
        Update: {
          aliases?: string[]
          description?: string | null
          domain?: string
          equivalent_of?: string | null
          id?: string
          kind?: string
          layer?: string
          monthly_cost?: number | null
          name?: string
          next_action?: string | null
          notes?: string | null
          owner?: string | null
          status?: Database["public"]["Enums"]["maturity_status"]
          tax_category?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "catalog_items_equivalent_of_fkey"
            columns: ["equivalent_of"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
        ]
      }
      change_requests: {
        Row: {
          attribute_id: string | null
          created_at: string
          field: string
          id: string
          item_id: string
          new_value: string | null
          old_value: string | null
          reason: string | null
          requested_by: string
          requester_email: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["request_status"]
        }
        ComputedFields: never
        Insert: {
          attribute_id?: string | null
          created_at?: string
          field: string
          id?: string
          item_id: string
          new_value?: string | null
          old_value?: string | null
          reason?: string | null
          requested_by?: string
          requester_email?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
        }
        Update: {
          attribute_id?: string | null
          created_at?: string
          field?: string
          id?: string
          item_id?: string
          new_value?: string | null
          old_value?: string | null
          reason?: string | null
          requested_by?: string
          requester_email?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "change_requests_attribute_id_fkey"
            columns: ["attribute_id"]
            isOneToOne: false
            referencedRelation: "item_attributes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_requests_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_attributes: {
        Row: {
          created_at: string
          id: string
          item_id: string
          name: string
          owner: string | null
          status: Database["public"]["Enums"]["maturity_status"]
          value: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          name: string
          owner?: string | null
          status?: Database["public"]["Enums"]["maturity_status"]
          value?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          name?: string
          owner?: string | null
          status?: Database["public"]["Enums"]["maturity_status"]
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "item_attributes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_evidence: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          item_id: string
          label: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          item_id: string
          label: string
          url: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          item_id?: string
          label?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_evidence_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
        ]
      }
      item_relations: {
        Row: {
          child_id: string
          parent_id: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          parent_id: string
        }
        Update: {
          child_id?: string
          parent_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_relations_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_relations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
        ]
      }
      status_history: {
        Row: {
          changed_by: string | null
          created_at: string
          from_status: Database["public"]["Enums"]["maturity_status"] | null
          gate: string | null
          id: string
          item_id: string
          note: string | null
          to_status: Database["public"]["Enums"]["maturity_status"]
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["maturity_status"] | null
          gate?: string | null
          id?: string
          item_id: string
          note?: string | null
          to_status: Database["public"]["Enums"]["maturity_status"]
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_status?: Database["public"]["Enums"]["maturity_status"] | null
          gate?: string | null
          id?: string
          item_id?: string
          note?: string | null
          to_status?: Database["public"]["Enums"]["maturity_status"]
        }
        Relationships: [
          {
            foreignKeyName: "status_history_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "catalog_items"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_first_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      grant_role_by_email: {
        Args: { _email: string; _role: Database["public"]["Enums"]["app_role"] }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_company_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_reviewer: { Args: { _user_id: string }; Returns: boolean }
      list_role_members: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }[]
      }
      review_change_request: {
        Args: { _approve: boolean; _id: string; _note: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "psr_team"
      maturity_status:
        | "simulated"
        | "reviewed"
        | "validated"
        | "implemented"
        | "operational"
      request_status: "pending" | "approved" | "rejected"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "psr_team"],
      maturity_status: [
        "simulated",
        "reviewed",
        "validated",
        "implemented",
        "operational",
      ],
      request_status: ["pending", "approved", "rejected"],
    },
  },
} as const
