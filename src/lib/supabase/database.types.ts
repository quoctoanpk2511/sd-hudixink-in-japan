export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      app_settings: {
        Row: {
          description: string | null;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
        };
        Update: {
          description?: string | null;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      app_settings_history: {
        Row: {
          changed_at: string;
          changed_by: string | null;
          id: number;
          key: string;
          new_value: Json | null;
          old_value: Json | null;
        };
        ComputedFields: never;
        Insert: {
          changed_at?: string;
          changed_by?: string | null;
          id?: never;
          key: string;
          new_value?: Json | null;
          old_value?: Json | null;
        };
        Update: {
          changed_at?: string;
          changed_by?: string | null;
          id?: never;
          key?: string;
          new_value?: Json | null;
          old_value?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "app_settings_history_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          changed_at: string;
          changed_by: string | null;
          id: number;
          new_data: Json | null;
          old_data: Json | null;
          record_id: string | null;
          table_name: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          changed_at?: string;
          changed_by?: string | null;
          id?: never;
          new_data?: Json | null;
          old_data?: Json | null;
          record_id?: string | null;
          table_name: string;
        };
        Update: {
          action?: string;
          changed_at?: string;
          changed_by?: string | null;
          id?: never;
          new_data?: Json | null;
          old_data?: Json | null;
          record_id?: string | null;
          table_name?: string;
        };
        Relationships: [];
      };
      batch_costs: {
        Row: {
          amount_vnd: number;
          batch_id: string;
          created_at: string;
          id: string;
          note: string | null;
          type: string;
        };
        ComputedFields: never;
        Insert: {
          amount_vnd: number;
          batch_id: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          type: string;
        };
        Update: {
          amount_vnd?: number;
          batch_id?: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "batch_costs_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "batch_costs_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_batch_summary";
            referencedColumns: ["batch_id"];
          },
        ];
      };
      batch_parcels: {
        Row: {
          batch_id: string;
          height_cm: number | null;
          id: string;
          label: string | null;
          length_cm: number | null;
          weight_kg: number;
          width_cm: number | null;
        };
        ComputedFields: never;
        Insert: {
          batch_id: string;
          height_cm?: number | null;
          id?: string;
          label?: string | null;
          length_cm?: number | null;
          weight_kg: number;
          width_cm?: number | null;
        };
        Update: {
          batch_id?: string;
          height_cm?: number | null;
          id?: string;
          label?: string | null;
          length_cm?: number | null;
          weight_kg?: number;
          width_cm?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "batch_parcels_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "batch_parcels_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_batch_summary";
            referencedColumns: ["batch_id"];
          },
        ];
      };
      batches: {
        Row: {
          allocation_method: string;
          arrived_date: string | null;
          carrier_id: string | null;
          chargeable_weight_kg: number | null;
          code: string;
          courier_name: string | null;
          courier_phone: string | null;
          created_at: string;
          created_by: string | null;
          eta: string | null;
          flight_no: string | null;
          fx_rate_jpy_vnd: number | null;
          id: string;
          min_fee: number | null;
          name: string | null;
          note: string | null;
          rate_currency: string;
          rate_per_kg: number | null;
          ship_date: string | null;
          shipping_actual_vnd: number | null;
          shipping_calculated_vnd: number | null;
          status: string;
          tracking_no: string | null;
          transport_mode: string;
          updated_at: string;
          volumetric_divisor: number;
          weight_basis: string;
        };
        ComputedFields: never;
        Insert: {
          allocation_method?: string;
          arrived_date?: string | null;
          carrier_id?: string | null;
          chargeable_weight_kg?: number | null;
          code: string;
          courier_name?: string | null;
          courier_phone?: string | null;
          created_at?: string;
          created_by?: string | null;
          eta?: string | null;
          flight_no?: string | null;
          fx_rate_jpy_vnd?: number | null;
          id?: string;
          min_fee?: number | null;
          name?: string | null;
          note?: string | null;
          rate_currency?: string;
          rate_per_kg?: number | null;
          ship_date?: string | null;
          shipping_actual_vnd?: number | null;
          shipping_calculated_vnd?: number | null;
          status?: string;
          tracking_no?: string | null;
          transport_mode?: string;
          updated_at?: string;
          volumetric_divisor?: number;
          weight_basis?: string;
        };
        Update: {
          allocation_method?: string;
          arrived_date?: string | null;
          carrier_id?: string | null;
          chargeable_weight_kg?: number | null;
          code?: string;
          courier_name?: string | null;
          courier_phone?: string | null;
          created_at?: string;
          created_by?: string | null;
          eta?: string | null;
          flight_no?: string | null;
          fx_rate_jpy_vnd?: number | null;
          id?: string;
          min_fee?: number | null;
          name?: string | null;
          note?: string | null;
          rate_currency?: string;
          rate_per_kg?: number | null;
          ship_date?: string | null;
          shipping_actual_vnd?: number | null;
          shipping_calculated_vnd?: number | null;
          status?: string;
          tracking_no?: string | null;
          transport_mode?: string;
          updated_at?: string;
          volumetric_divisor?: number;
          weight_basis?: string;
        };
        Relationships: [
          {
            foreignKeyName: "batches_carrier_id_fkey";
            columns: ["carrier_id"];
            isOneToOne: false;
            referencedRelation: "carriers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "batches_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      brands: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          name_origin: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          name_origin?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          name_origin?: string | null;
        };
        Relationships: [];
      };
      carriers: {
        Row: {
          code: string;
          contact: string | null;
          created_at: string;
          id: string;
          is_active: boolean;
          lead_time_days: number | null;
          min_fee: number | null;
          name: string;
          note: string | null;
          rate_currency: string;
          rate_per_kg: number | null;
          tracking_url_tpl: string | null;
          updated_at: string;
          volumetric_divisor: number;
          weight_basis: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          contact?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          lead_time_days?: number | null;
          min_fee?: number | null;
          name: string;
          note?: string | null;
          rate_currency?: string;
          rate_per_kg?: number | null;
          tracking_url_tpl?: string | null;
          updated_at?: string;
          volumetric_divisor?: number;
          weight_basis?: string;
        };
        Update: {
          code?: string;
          contact?: string | null;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          lead_time_days?: number | null;
          min_fee?: number | null;
          name?: string;
          note?: string | null;
          rate_currency?: string;
          rate_per_kg?: number | null;
          tracking_url_tpl?: string | null;
          updated_at?: string;
          volumetric_divisor?: number;
          weight_basis?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          code: string;
          id: string;
          is_active: boolean;
          name: string;
          name_ja: string | null;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          id?: string;
          is_active?: boolean;
          name: string;
          name_ja?: string | null;
          sort_order?: number;
        };
        Update: {
          code?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          name_ja?: string | null;
          sort_order?: number;
        };
        Relationships: [];
      };
      customer_addresses: {
        Row: {
          address: string;
          created_at: string;
          customer_id: string;
          id: string;
          is_default: boolean;
          label: string;
          phone: string | null;
          recipient: string | null;
        };
        ComputedFields: never;
        Insert: {
          address: string;
          created_at?: string;
          customer_id: string;
          id?: string;
          is_default?: boolean;
          label?: string;
          phone?: string | null;
          recipient?: string | null;
        };
        Update: {
          address?: string;
          created_at?: string;
          customer_id?: string;
          id?: string;
          is_default?: boolean;
          label?: string;
          phone?: string | null;
          recipient?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "customer_addresses_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_addresses_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
        ];
      };
      customers: {
        Row: {
          code: string;
          created_at: string;
          facebook: string | null;
          group_code: string;
          id: string;
          is_active: boolean;
          markup_pct: number | null;
          name: string;
          note: string | null;
          phone: string | null;
          updated_at: string;
          zalo: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          facebook?: string | null;
          group_code?: string;
          id?: string;
          is_active?: boolean;
          markup_pct?: number | null;
          name: string;
          note?: string | null;
          phone?: string | null;
          updated_at?: string;
          zalo?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          facebook?: string | null;
          group_code?: string;
          id?: string;
          is_active?: boolean;
          markup_pct?: number | null;
          name?: string;
          note?: string | null;
          phone?: string | null;
          updated_at?: string;
          zalo?: string | null;
        };
        Relationships: [];
      };
      number_range_objects: {
        Row: {
          description: string | null;
          object: string;
          pad: number;
          prefix: string;
          yearly: boolean;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          object: string;
          pad?: number;
          prefix: string;
          yearly?: boolean;
        };
        Update: {
          description?: string | null;
          object?: string;
          pad?: number;
          prefix?: string;
          yearly?: boolean;
        };
        Relationships: [];
      };
      number_ranges: {
        Row: {
          next_value: number;
          object: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          next_value?: number;
          object: string;
          year: number;
        };
        Update: {
          next_value?: number;
          object?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "number_ranges_object_fkey";
            columns: ["object"];
            isOneToOne: false;
            referencedRelation: "number_range_objects";
            referencedColumns: ["object"];
          },
        ];
      };
      order_item_costs: {
        Row: {
          currency: string | null;
          est_unit_packing_vnd: number | null;
          est_unit_shipping_vnd: number | null;
          fx_rate_jpy_vnd: number | null;
          markup_pct: number | null;
          order_item_id: string;
          purchase_date: string | null;
          shipping_override: boolean;
          suggested_unit_price_vnd: number | null;
          unit_cost_jpy: number | null;
          unit_other_vnd: number | null;
          unit_packing_vnd: number | null;
          unit_shipping_vnd: number | null;
          updated_at: string;
          vendor_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          currency?: string | null;
          est_unit_packing_vnd?: number | null;
          est_unit_shipping_vnd?: number | null;
          fx_rate_jpy_vnd?: number | null;
          markup_pct?: number | null;
          order_item_id: string;
          purchase_date?: string | null;
          shipping_override?: boolean;
          suggested_unit_price_vnd?: number | null;
          unit_cost_jpy?: number | null;
          unit_other_vnd?: number | null;
          unit_packing_vnd?: number | null;
          unit_shipping_vnd?: number | null;
          updated_at?: string;
          vendor_id?: string | null;
        };
        Update: {
          currency?: string | null;
          est_unit_packing_vnd?: number | null;
          est_unit_shipping_vnd?: number | null;
          fx_rate_jpy_vnd?: number | null;
          markup_pct?: number | null;
          order_item_id?: string;
          purchase_date?: string | null;
          shipping_override?: boolean;
          suggested_unit_price_vnd?: number | null;
          unit_cost_jpy?: number | null;
          unit_other_vnd?: number | null;
          unit_packing_vnd?: number | null;
          unit_shipping_vnd?: number | null;
          updated_at?: string;
          vendor_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_data_quality";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_details";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_financials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_prices";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_quote_queue";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_quote_waiting";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_vendor_id_fkey";
            columns: ["vendor_id"];
            isOneToOne: false;
            referencedRelation: "vendors";
            referencedColumns: ["id"];
          },
        ];
      };
      order_item_expiries: {
        Row: {
          expiry_date: string;
          order_item_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          expiry_date: string;
          order_item_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          expiry_date?: string;
          order_item_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_data_quality";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_details";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_financials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_prices";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_quote_queue";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_quote_waiting";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      order_item_history: {
        Row: {
          changed_at: string;
          changed_by: string | null;
          field: string;
          id: number;
          new_value: string | null;
          note: string | null;
          old_value: string | null;
          order_item_id: string;
        };
        ComputedFields: never;
        Insert: {
          changed_at?: string;
          changed_by?: string | null;
          field: string;
          id?: never;
          new_value?: string | null;
          note?: string | null;
          old_value?: string | null;
          order_item_id: string;
        };
        Update: {
          changed_at?: string;
          changed_by?: string | null;
          field?: string;
          id?: never;
          new_value?: string | null;
          note?: string | null;
          old_value?: string | null;
          order_item_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_item_history_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_history_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_history_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_data_quality";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_history_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_order_item_details";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_history_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_order_item_financials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_history_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_order_item_prices";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "order_item_history_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_quote_queue";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_history_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_quote_waiting";
            referencedColumns: ["id"];
          },
        ];
      };
      order_items: {
        Row: {
          accept_note: string | null;
          accepted_at: string | null;
          accepted_by: string | null;
          batch_id: string | null;
          created_at: string;
          id: string;
          line_no: number;
          needs_review: boolean;
          note: string | null;
          price_status: string;
          qty: number;
          quoted_at: string | null;
          quoted_by: string | null;
          requested_text: string;
          review_reason: string | null;
          sales_order_id: string;
          status: string;
          transferred_from_item_id: string | null;
          unit_price_vnd: number | null;
          updated_at: string;
          variant_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          accept_note?: string | null;
          accepted_at?: string | null;
          accepted_by?: string | null;
          batch_id?: string | null;
          created_at?: string;
          id?: string;
          line_no: number;
          needs_review?: boolean;
          note?: string | null;
          price_status?: string;
          qty?: number;
          quoted_at?: string | null;
          quoted_by?: string | null;
          requested_text: string;
          review_reason?: string | null;
          sales_order_id: string;
          status?: string;
          transferred_from_item_id?: string | null;
          unit_price_vnd?: number | null;
          updated_at?: string;
          variant_id?: string | null;
        };
        Update: {
          accept_note?: string | null;
          accepted_at?: string | null;
          accepted_by?: string | null;
          batch_id?: string | null;
          created_at?: string;
          id?: string;
          line_no?: number;
          needs_review?: boolean;
          note?: string | null;
          price_status?: string;
          qty?: number;
          quoted_at?: string | null;
          quoted_by?: string | null;
          requested_text?: string;
          review_reason?: string | null;
          sales_order_id?: string;
          status?: string;
          transferred_from_item_id?: string | null;
          unit_price_vnd?: number | null;
          updated_at?: string;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_accepted_by_fkey";
            columns: ["accepted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_batch_summary";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "order_items_quoted_by_fkey";
            columns: ["quoted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "sales_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "v_sales_order_summary";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_transferred_from_item_id_fkey";
            columns: ["transferred_from_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_transferred_from_item_id_fkey";
            columns: ["transferred_from_item_id"];
            isOneToOne: false;
            referencedRelation: "v_data_quality";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_transferred_from_item_id_fkey";
            columns: ["transferred_from_item_id"];
            isOneToOne: false;
            referencedRelation: "v_order_item_details";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_transferred_from_item_id_fkey";
            columns: ["transferred_from_item_id"];
            isOneToOne: false;
            referencedRelation: "v_order_item_financials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_transferred_from_item_id_fkey";
            columns: ["transferred_from_item_id"];
            isOneToOne: false;
            referencedRelation: "v_order_item_prices";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "order_items_transferred_from_item_id_fkey";
            columns: ["transferred_from_item_id"];
            isOneToOne: false;
            referencedRelation: "v_quote_queue";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_transferred_from_item_id_fkey";
            columns: ["transferred_from_item_id"];
            isOneToOne: false;
            referencedRelation: "v_quote_waiting";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
        ];
      };
      payment_allocations: {
        Row: {
          amount_vnd: number;
          payment_id: string;
          sales_order_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_vnd: number;
          payment_id: string;
          sales_order_id: string;
        };
        Update: {
          amount_vnd?: number;
          payment_id?: string;
          sales_order_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_allocations_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_allocations_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "sales_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_allocations_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "v_sales_order_summary";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount_vnd: number;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          id: string;
          kind: string;
          method: string;
          note: string | null;
          paid_at: string;
          reference: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          amount_vnd: number;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          id?: string;
          kind?: string;
          method?: string;
          note?: string | null;
          paid_at?: string;
          reference?: string | null;
          status?: string;
        };
        Update: {
          amount_vnd?: number;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          id?: string;
          kind?: string;
          method?: string;
          note?: string | null;
          paid_at?: string;
          reference?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
        ];
      };
      permissions: {
        Row: {
          code: string;
          description: string;
          module: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          description: string;
          module: string;
        };
        Update: {
          code?: string;
          description?: string;
          module?: string;
        };
        Relationships: [];
      };
      product_aliases: {
        Row: {
          alias: string;
          id: string;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          alias: string;
          id?: string;
          variant_id: string;
        };
        Update: {
          alias?: string;
          id?: string;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_aliases_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_aliases_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
        ];
      };
      product_variants: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          jan_code: string | null;
          label: string;
          last_price_vnd: number | null;
          product_id: string;
          ref_cost_currency: string | null;
          ref_cost_jpy: number | null;
          updated_at: string;
          variant_sku: string;
          weight_g: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          jan_code?: string | null;
          label?: string;
          last_price_vnd?: number | null;
          product_id: string;
          ref_cost_jpy?: number | null;
          updated_at?: string;
          variant_sku: string;
          weight_g?: number | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          jan_code?: string | null;
          label?: string;
          last_price_vnd?: number | null;
          product_id?: string;
          ref_cost_jpy?: number | null;
          updated_at?: string;
          variant_sku?: string;
          weight_g?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          brand_id: string | null;
          category_id: string | null;
          created_at: string;
          id: string;
          image_urls: string[];
          is_active: boolean;
          markup_pct: number | null;
          name_origin: string | null;
          name_vi: string;
          note: string | null;
          shipping_restrictions: string[];
          sku: string;
          source_url: string | null;
          uom: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          brand_id?: string | null;
          category_id?: string | null;
          created_at?: string;
          id?: string;
          image_urls?: string[];
          is_active?: boolean;
          markup_pct?: number | null;
          name_origin?: string | null;
          name_vi: string;
          note?: string | null;
          shipping_restrictions?: string[];
          sku: string;
          source_url?: string | null;
          uom?: string;
          updated_at?: string;
        };
        Update: {
          brand_id?: string | null;
          category_id?: string | null;
          created_at?: string;
          id?: string;
          image_urls?: string[];
          is_active?: boolean;
          markup_pct?: number | null;
          name_origin?: string | null;
          name_vi?: string;
          note?: string | null;
          shipping_restrictions?: string[];
          sku?: string;
          source_url?: string | null;
          uom?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          email_verified_at: string | null;
          full_name: string;
          id: string;
          is_active: boolean;
          locale: string;
          phone: string | null;
          region: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email_verified_at?: string | null;
          full_name?: string;
          id: string;
          is_active?: boolean;
          locale?: string;
          phone?: string | null;
          region?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email_verified_at?: string | null;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          locale?: string;
          phone?: string | null;
          region?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      purchase_items: {
        Row: {
          id: string;
          order_item_id: string | null;
          purchase_id: string;
          qty: number;
          unit_cost_jpy: number;
          variant_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          order_item_id?: string | null;
          purchase_id: string;
          qty: number;
          unit_cost_jpy: number;
          variant_id?: string | null;
        };
        Update: {
          id?: string;
          order_item_id?: string | null;
          purchase_id?: string;
          qty?: number;
          unit_cost_jpy?: number;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_data_quality";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_order_item_details";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_order_item_financials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_order_item_prices";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "purchase_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_quote_queue";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "v_quote_waiting";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_items_purchase_id_fkey";
            columns: ["purchase_id"];
            isOneToOne: false;
            referencedRelation: "purchases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
        ];
      };
      purchases: {
        Row: {
          currency: string;
          created_at: string;
          created_by: string | null;
          fx_rate_jpy_vnd: number;
          id: string;
          note: string | null;
          po_number: string;
          purchase_date: string;
          receipt_url: string | null;
          status: string;
          updated_at: string;
          vendor_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          currency?: string;
          created_at?: string;
          created_by?: string | null;
          fx_rate_jpy_vnd?: number;
          id?: string;
          note?: string | null;
          po_number: string;
          purchase_date?: string;
          receipt_url?: string | null;
          status?: string;
          updated_at?: string;
          vendor_id?: string | null;
        };
        Update: {
          currency?: string;
          created_at?: string;
          created_by?: string | null;
          fx_rate_jpy_vnd?: number;
          id?: string;
          note?: string | null;
          po_number?: string;
          purchase_date?: string;
          receipt_url?: string | null;
          status?: string;
          updated_at?: string;
          vendor_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "purchases_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchases_vendor_id_fkey";
            columns: ["vendor_id"];
            isOneToOne: false;
            referencedRelation: "vendors";
            referencedColumns: ["id"];
          },
        ];
      };
      quotation_items: {
        Row: {
          accepted: boolean | null;
          est_unit_cost_jpy: number | null;
          id: string;
          line_no: number;
          note: string | null;
          qty: number;
          quotation_id: string;
          requested_text: string;
          unit_price_vnd: number | null;
          variant_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted?: boolean | null;
          est_unit_cost_jpy?: number | null;
          id?: string;
          line_no: number;
          note?: string | null;
          qty?: number;
          quotation_id: string;
          requested_text: string;
          unit_price_vnd?: number | null;
          variant_id?: string | null;
        };
        Update: {
          accepted?: boolean | null;
          est_unit_cost_jpy?: number | null;
          id?: string;
          line_no?: number;
          note?: string | null;
          qty?: number;
          quotation_id?: string;
          requested_text?: string;
          unit_price_vnd?: number | null;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "quotation_items_quotation_id_fkey";
            columns: ["quotation_id"];
            isOneToOne: false;
            referencedRelation: "quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotation_items_quotation_id_fkey";
            columns: ["quotation_id"];
            isOneToOne: false;
            referencedRelation: "v_quotation_summary";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotation_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotation_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
        ];
      };
      quotations: {
        Row: {
          channel: string;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          deposit_pct: number;
          id: string;
          note: string | null;
          owner_id: string | null;
          qt_number: string;
          quote_date: string;
          sales_order_id: string | null;
          status: string;
          status_at: string | null;
          status_by: string | null;
          status_note: string | null;
          updated_at: string;
          valid_until: string | null;
        };
        ComputedFields: never;
        Insert: {
          channel?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          deposit_pct?: number;
          id?: string;
          note?: string | null;
          owner_id?: string | null;
          qt_number: string;
          quote_date: string;
          sales_order_id?: string | null;
          status?: string;
          status_at?: string | null;
          status_by?: string | null;
          status_note?: string | null;
          updated_at?: string;
          valid_until?: string | null;
        };
        Update: {
          channel?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          deposit_pct?: number;
          id?: string;
          note?: string | null;
          owner_id?: string | null;
          qt_number?: string;
          quote_date?: string;
          sales_order_id?: string | null;
          status?: string;
          status_at?: string | null;
          status_by?: string | null;
          status_note?: string | null;
          updated_at?: string;
          valid_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "quotations_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
          {
            foreignKeyName: "quotations_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "sales_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "v_sales_order_summary";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_status_by_fkey";
            columns: ["status_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      role_permissions: {
        Row: {
          permission_code: string;
          role_id: string;
        };
        ComputedFields: never;
        Insert: {
          permission_code: string;
          role_id: string;
        };
        Update: {
          permission_code?: string;
          role_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_code_fkey";
            columns: ["permission_code"];
            isOneToOne: false;
            referencedRelation: "permissions";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey";
            columns: ["role_id"];
            isOneToOne: false;
            referencedRelation: "roles";
            referencedColumns: ["id"];
          },
        ];
      };
      roles: {
        Row: {
          code: string;
          created_at: string;
          description: string | null;
          id: string;
          is_system: boolean;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_system?: boolean;
          name: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_system?: boolean;
          name?: string;
        };
        Relationships: [];
      };
      sales_orders: {
        Row: {
          address_id: string | null;
          channel: string;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          deposit_pct: number;
          id: string;
          note: string | null;
          order_date: string;
          owner_id: string | null;
          so_number: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address_id?: string | null;
          channel?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          deposit_pct?: number;
          id?: string;
          note?: string | null;
          order_date?: string;
          owner_id?: string | null;
          so_number: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          address_id?: string | null;
          channel?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          deposit_pct?: number;
          id?: string;
          note?: string | null;
          order_date?: string;
          owner_id?: string | null;
          so_number?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sales_orders_address_id_fkey";
            columns: ["address_id"];
            isOneToOne: false;
            referencedRelation: "customer_addresses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_orders_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
          {
            foreignKeyName: "sales_orders_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          granted_at: string;
          granted_by: string | null;
          role_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted_at?: string;
          granted_by?: string | null;
          role_id: string;
          user_id: string;
        };
        Update: {
          granted_at?: string;
          granted_by?: string | null;
          role_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_roles_role_id_fkey";
            columns: ["role_id"];
            isOneToOne: false;
            referencedRelation: "roles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      vendors: {
        Row: {
          address: string | null;
          code: string;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          note: string | null;
          tax_free: boolean;
          type: string;
          updated_at: string;
          url: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          code: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          note?: string | null;
          tax_free?: boolean;
          type?: string;
          updated_at?: string;
          url?: string | null;
        };
        Update: {
          address?: string | null;
          code?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          note?: string | null;
          tax_free?: boolean;
          type?: string;
          updated_at?: string;
          url?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      v_batch_summary: {
        Row: {
          batch_id: string;
          carrier_id: string | null;
          chargeable_weight_kg: number | null;
          code: string;
          created_at: string;
          expected_revenue_vnd: number | null;
          gross_profit_vnd: number | null;
          line_count: number | null;
          margin: number | null;
          name: string | null;
          needs_review_count: number | null;
          revenue_vnd: number | null;
          ship_date: string | null;
          shipping_actual_vnd: number | null;
          shipping_calculated_vnd: number | null;
          status: string;
          total_cost_vnd: number | null;
          tracking_no: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "batches_carrier_id_fkey";
            columns: ["carrier_id"];
            isOneToOne: false;
            referencedRelation: "carriers";
            referencedColumns: ["id"];
          },
        ];
      };
      v_customer_balance: {
        Row: {
          balance_vnd: number | null;
          code: string;
          customer_id: string;
          delivered_vnd: number | null;
          last_delivery_at: string | null;
          last_payment_at: string | null;
          name: string;
          oldest_unpaid_delivery_at: string | null;
          order_count: number | null;
          ordered_vnd: number | null;
          paid_vnd: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      v_customer_ledger: {
        Row: {
          credit_vnd: number | null;
          customer_id: string | null;
          debit_vnd: number | null;
          description: string | null;
          entry_at: string | null;
          kind: string | null;
          line_no: number | null;
          method: string | null;
          qty: number | null;
          ref_id: string | null;
          sales_order_id: string | null;
          so_number: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      v_data_quality: {
        Row: {
          batch_code: string | null;
          batch_id: string | null;
          customer_id: string;
          customer_name: string | null;
          id: string;
          issues: string[] | null;
          line_no: number;
          needs_review: boolean;
          price_status: string;
          product_name: string | null;
          qty: number;
          requested_text: string;
          review_reason: string | null;
          sales_order_id: string;
          so_number: string;
          status: string;
          variant_id: string | null;
          variant_label: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_batch_summary";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "sales_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "v_sales_order_summary";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
        ];
      };
      v_item_expiry: {
        Row: {
          days_left: number | null;
          expiry_date: string;
          is_warning: boolean | null;
          order_item_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_data_quality";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_details";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_financials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_prices";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_quote_queue";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_expiries_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_quote_waiting";
            referencedColumns: ["id"];
          },
        ];
      };
      v_order_item_details: {
        Row: {
          cost_currency: string | null;
          accept_note: string | null;
          accepted_at: string | null;
          batch_code: string | null;
          batch_id: string | null;
          brand_name: string | null;
          customer_code: string | null;
          customer_id: string;
          customer_name: string | null;
          est_unit_packing_vnd: number | null;
          est_unit_shipping_vnd: number | null;
          fx_rate_jpy_vnd: number | null;
          gross_profit_vnd: number | null;
          id: string;
          is_complete: boolean | null;
          line_amount_vnd: number | null;
          line_no: number;
          margin: number | null;
          markup_pct: number | null;
          needs_review: boolean;
          note: string | null;
          order_date: string;
          price_status: string;
          product_name: string | null;
          purchase_date: string | null;
          qty: number;
          quoted_at: string | null;
          requested_text: string;
          revenue_vnd: number | null;
          review_reason: string | null;
          sales_order_id: string;
          shipping_override: boolean | null;
          so_number: string;
          status: string;
          suggested_unit_price_vnd: number | null;
          total_cost_vnd: number | null;
          unit_cost_jpy: number | null;
          unit_cost_vnd: number | null;
          unit_other_vnd: number | null;
          unit_packing_vnd: number | null;
          unit_price_vnd: number | null;
          unit_shipping_vnd: number | null;
          variant_id: string | null;
          variant_label: string | null;
          variant_sku: string | null;
          vendor_name: string | null;
          weight_g: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_batch_summary";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "sales_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "v_sales_order_summary";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
        ];
      };
      v_order_item_financials: {
        Row: {
          cost_currency: string | null;
          batch_id: string | null;
          customer_id: string;
          fx_rate_jpy_vnd: number | null;
          gross_profit_vnd: number | null;
          id: string;
          is_complete: boolean | null;
          line_amount_vnd: number | null;
          line_no: number;
          margin: number | null;
          needs_review: boolean;
          price_status: string;
          purchase_date: string | null;
          qty: number;
          requested_text: string;
          revenue_vnd: number | null;
          review_reason: string | null;
          sales_order_id: string;
          so_number: string;
          status: string;
          suggested_unit_price_vnd: number | null;
          total_cost_vnd: number | null;
          unit_cost_jpy: number | null;
          unit_cost_vnd: number | null;
          unit_other_vnd: number | null;
          unit_packing_vnd: number | null;
          unit_price_vnd: number | null;
          unit_shipping_vnd: number | null;
          variant_id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_batch_summary";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "sales_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "v_sales_order_summary";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
        ];
      };
      v_order_item_prices: {
        Row: {
          has_price: boolean | null;
          order_item_id: string;
          sales_order_id: string;
          unit_price_vnd: number | null;
        };
        ComputedFields: never;
        Insert: {
          has_price?: never;
          order_item_id?: string | null;
          sales_order_id?: string | null;
          unit_price_vnd?: never;
        };
        Update: {
          has_price?: never;
          order_item_id?: string | null;
          sales_order_id?: string | null;
          unit_price_vnd?: never;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "sales_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "v_sales_order_summary";
            referencedColumns: ["id"];
          },
        ];
      };
      v_order_item_suggested_prices: {
        Row: {
          order_item_id: string;
          suggested_unit_price_vnd: number | null;
        };
        ComputedFields: never;
        Insert: {
          order_item_id?: string | null;
          suggested_unit_price_vnd?: never;
        };
        Update: {
          order_item_id?: string | null;
          suggested_unit_price_vnd?: never;
        };
        Relationships: [
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_data_quality";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_details";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_financials";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_order_item_prices";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_quote_queue";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_costs_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "v_quote_waiting";
            referencedColumns: ["id"];
          },
        ];
      };
      v_purchase_item_costs: {
        Row: {
          cost_currency: string | null;
          purchase_id: string;
          purchase_item_id: string;
          unit_cost_jpy: number | null;
        };
        ComputedFields: never;
        Insert: {
          purchase_id?: string | null;
          purchase_item_id?: string | null;
          unit_cost_jpy?: never;
        };
        Update: {
          purchase_id?: string | null;
          purchase_item_id?: string | null;
          unit_cost_jpy?: never;
        };
        Relationships: [
          {
            foreignKeyName: "purchase_items_purchase_id_fkey";
            columns: ["purchase_id"];
            isOneToOne: false;
            referencedRelation: "purchases";
            referencedColumns: ["id"];
          },
        ];
      };
      v_quotation_items: {
        Row: {
          cost_currency: string | null;
          accepted: boolean | null;
          est_unit_cost_jpy: number | null;
          has_price: boolean | null;
          id: string;
          line_no: number;
          note: string | null;
          product_name: string | null;
          qty: number;
          quotation_id: string;
          requested_text: string;
          unit_price_vnd: number | null;
          variant_id: string | null;
          variant_label: string | null;
          variant_sku: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "quotation_items_quotation_id_fkey";
            columns: ["quotation_id"];
            isOneToOne: false;
            referencedRelation: "quotations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotation_items_quotation_id_fkey";
            columns: ["quotation_id"];
            isOneToOne: false;
            referencedRelation: "v_quotation_summary";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotation_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotation_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
        ];
      };
      v_quotation_summary: {
        Row: {
          customer_id: string;
          customer_name: string;
          id: string;
          line_count: number | null;
          owner_id: string | null;
          owner_name: string | null;
          qt_number: string;
          quote_date: string;
          sales_order_id: string | null;
          so_number: string | null;
          status: string;
          total_vnd: number | null;
          valid_until: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "quotations_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
          {
            foreignKeyName: "quotations_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "sales_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "v_sales_order_summary";
            referencedColumns: ["id"];
          },
        ];
      };
      v_quote_queue: {
        Row: {
          cost_currency: string | null;
          accept_note: string | null;
          accepted_at: string | null;
          batch_code: string | null;
          batch_id: string | null;
          brand_name: string | null;
          customer_code: string | null;
          customer_id: string;
          customer_name: string | null;
          days_since_purchase: number | null;
          est_unit_packing_vnd: number | null;
          est_unit_shipping_vnd: number | null;
          fx_rate_jpy_vnd: number | null;
          gross_profit_vnd: number | null;
          id: string;
          is_complete: boolean | null;
          line_amount_vnd: number | null;
          line_no: number;
          margin: number | null;
          markup_pct: number | null;
          needs_review: boolean;
          note: string | null;
          order_date: string;
          price_status: string;
          product_name: string | null;
          purchase_date: string | null;
          qty: number;
          quoted_at: string | null;
          requested_text: string;
          revenue_vnd: number | null;
          review_reason: string | null;
          sales_order_id: string;
          shipping_override: boolean | null;
          so_number: string;
          status: string;
          suggested_unit_price_vnd: number | null;
          total_cost_vnd: number | null;
          unit_cost_jpy: number | null;
          unit_cost_vnd: number | null;
          unit_other_vnd: number | null;
          unit_packing_vnd: number | null;
          unit_price_vnd: number | null;
          unit_shipping_vnd: number | null;
          variant_id: string | null;
          variant_label: string | null;
          variant_sku: string | null;
          vendor_name: string | null;
          weight_g: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_batch_summary";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "sales_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "v_sales_order_summary";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
        ];
      };
      v_quote_waiting: {
        Row: {
          cost_currency: string | null;
          accept_note: string | null;
          accepted_at: string | null;
          batch_code: string | null;
          batch_id: string | null;
          brand_name: string | null;
          customer_code: string | null;
          customer_id: string;
          customer_name: string | null;
          days_waiting: number | null;
          est_unit_packing_vnd: number | null;
          est_unit_shipping_vnd: number | null;
          fx_rate_jpy_vnd: number | null;
          gross_profit_vnd: number | null;
          id: string;
          is_complete: boolean | null;
          is_overdue: boolean | null;
          line_amount_vnd: number | null;
          line_no: number;
          margin: number | null;
          markup_pct: number | null;
          needs_review: boolean;
          note: string | null;
          order_date: string;
          price_status: string;
          product_name: string | null;
          purchase_date: string | null;
          qty: number;
          quoted_at: string | null;
          requested_text: string;
          revenue_vnd: number | null;
          review_reason: string | null;
          sales_order_id: string;
          shipping_override: boolean | null;
          so_number: string;
          status: string;
          suggested_unit_price_vnd: number | null;
          total_cost_vnd: number | null;
          unit_cost_jpy: number | null;
          unit_cost_vnd: number | null;
          unit_other_vnd: number | null;
          unit_packing_vnd: number | null;
          unit_price_vnd: number | null;
          unit_shipping_vnd: number | null;
          variant_id: string | null;
          variant_label: string | null;
          variant_sku: string | null;
          vendor_name: string | null;
          weight_g: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "v_batch_summary";
            referencedColumns: ["batch_id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "sales_orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_sales_order_id_fkey";
            columns: ["sales_order_id"];
            isOneToOne: false;
            referencedRelation: "v_sales_order_summary";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
        ];
      };
      v_sales_order_summary: {
        Row: {
          customer_id: string;
          customer_name: string;
          deposit_pct: number;
          deposit_received_vnd: number | null;
          deposit_required_vnd: number | null;
          deposit_shortfall_vnd: number | null;
          id: string;
          line_count: number | null;
          needs_review_count: number | null;
          order_date: string;
          quoted_total_vnd: number | null;
          so_number: string;
          status: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "v_customer_balance";
            referencedColumns: ["customer_id"];
          },
        ];
      };
      v_variant_prices: {
        Row: {
          last_price_vnd: number | null;
          product_id: string;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          last_price_vnd?: never;
          product_id?: string | null;
          variant_id?: string | null;
        };
        Update: {
          last_price_vnd?: never;
          product_id?: string | null;
          variant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      v_variant_vendor_history: {
        Row: {
          cost_currency: string | null;
          last_purchase_date: string;
          last_unit_cost_jpy: number | null;
          times_bought: number | null;
          variant_id: string | null;
          vendor_id: string | null;
          vendor_name: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "purchase_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchase_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_prices";
            referencedColumns: ["variant_id"];
          },
          {
            foreignKeyName: "purchases_vendor_id_fkey";
            columns: ["vendor_id"];
            isOneToOne: false;
            referencedRelation: "vendors";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      _insert_order_items: { Args: { p_items: Json; p_order_id: string }; Returns: number };
      _order_is_fully_paid: { Args: { p_order_id: string }; Returns: boolean };
      _refresh_order_status: { Args: { p_order_id: string }; Returns: undefined };
      _stock_transfer_write: { Args: Record<PropertyKey, never>; Returns: boolean };
      _trusted_write: { Args: Record<PropertyKey, never>; Returns: boolean };
      add_order_items: { Args: { p_items: Json; p_order_id: string }; Returns: number };
      admin_list_users: {
        Args: Record<PropertyKey, never>;
        Returns: {
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          last_sign_in_at: string;
          region: string;
          role_codes: string[];
        }[];
      };
      allocate_amounts: { Args: { p_total: number; p_weights: number[] }; Returns: number[] };
      assign_items_to_batch: {
        Args: { p_batch_id: string; p_item_ids: string[] };
        Returns: number;
      };
      cancel_payment: { Args: { p_payment_id: string; p_reason: string }; Returns: undefined };
      cancel_purchase: { Args: { p_purchase_id: string; p_reason: string }; Returns: undefined };
      close_batch: { Args: { p_batch_id: string }; Returns: undefined };
      convert_quotation: {
        Args: { p_id: string; p_item_ids?: string[]; p_note?: string };
        Returns: string;
      };
      create_batch: {
        Args: {
          p_carrier_id: string;
          p_courier_name?: string;
          p_name: string;
          p_note: string;
          p_transport_mode?: string;
        };
        Returns: string;
      };
      create_purchase: {
        Args: {
          p_currency?: string;
          p_items: Json;
          p_note: string | null;
          p_purchase_date: string;
          p_vendor_id: string | null;
        };
        Returns: string;
      };
      create_sales_order: {
        Args: {
          p_address_id: string;
          p_channel: string;
          p_customer_id: string;
          p_deposit_pct: number;
          p_items: Json;
          p_note: string;
          p_order_date: string;
          p_owner_id?: string;
        };
        Returns: string;
      };
      cost_currency: { Args: Record<PropertyKey, never>; Returns: string };
      cost_fx_rate: { Args: Record<PropertyKey, never>; Returns: number };
      current_fx_rate: { Args: Record<PropertyKey, never>; Returns: number };
      current_permissions: { Args: Record<PropertyKey, never>; Returns: string[] };
      customer_group_markup: { Args: { p_group: string }; Returns: number };
      delete_cancelled_order: { Args: { p_order_id: string }; Returns: string };
      delete_carrier: { Args: { p_id: string }; Returns: string };
      delete_customer: { Args: { p_id: string }; Returns: string };
      delete_product: { Args: { p_id: string }; Returns: string };
      delete_vendor: { Args: { p_id: string }; Returns: string };
      has_permission: { Args: { perm: string }; Returns: boolean };
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      item_status_transition_allowed: { Args: { p_from: string; p_to: string }; Returns: boolean };
      next_document_number: { Args: { p_object: string }; Returns: string };
      order_is_fully_paid: { Args: { p_order_id: string }; Returns: boolean };
      quotation_price_hint: {
        Args: { p_cost_jpy?: number; p_customer_id: string; p_variant_id: string };
        Returns: {
          last_price_vnd: number;
          ref_cost_currency: string | null;
          ref_cost_jpy: number;
          suggested_unit_price_vnd: number;
        }[];
      };
      quote_order_items: { Args: { p_items: Json }; Returns: number };
      recalculate_batch: { Args: { p_batch_id: string }; Returns: undefined };
      record_payment: {
        Args: {
          p_allocations: Json;
          p_amount_vnd: number;
          p_customer_id: string;
          p_kind: string;
          p_method: string;
          p_note: string;
          p_paid_at: string;
          p_reference: string;
        };
        Returns: string;
      };
      refresh_order_status: { Args: { p_order_id: string }; Returns: undefined };
      reopen_item_price: { Args: { p_item_id: string }; Returns: undefined };
      require_any_permission: { Args: { perms: string[] }; Returns: undefined };
      require_permission: { Args: { perm: string }; Returns: undefined };
      respond_quote: {
        Args: { p_accepted: boolean; p_item_ids: string[]; p_note?: string };
        Returns: number;
      };
      save_quotation: {
        Args: {
          p_channel: string;
          p_currency?: string;
          p_customer_id: string;
          p_deposit_pct: number;
          p_id: string;
          p_items: Json;
          p_note: string;
          p_owner_id: string;
          p_quote_date: string;
          p_valid_until: string;
        };
        Returns: string;
      };
      search_variants: {
        Args: { p_limit?: number; p_query: string };
        Returns: {
          brand_name: string;
          product_id: string;
          product_name: string;
          ref_cost_currency: string | null;
          ref_cost_jpy: number;
          score: number;
          sku: string;
          variant_id: string;
          variant_label: string;
          variant_sku: string;
          weight_g: number;
        }[];
      };
      set_item_actual_costs: {
        Args: { p_order_item_id: string; p_unit_packing_vnd: number; p_unit_shipping_vnd: number };
        Returns: undefined;
      };
      set_my_locale: { Args: { p_locale: string }; Returns: undefined };
      set_order_items_status: {
        Args: { p_item_ids: string[]; p_note?: string; p_status: string };
        Returns: number;
      };
      set_quotation_status: {
        Args: { p_id: string; p_note?: string; p_status: string };
        Returns: undefined;
      };
      setting_numeric: { Args: { p_key: string }; Returns: number };
      setting_text: { Args: { p_key: string }; Returns: string };
      suggested_unit_price: {
        Args: {
          p_est_packing_vnd?: number;
          p_est_shipping_vnd?: number;
          p_fx_rate?: number;
          p_markup_pct?: number;
          p_rounding_vnd?: number;
          p_unit_cost_jpy: number;
        };
        Returns: number;
      };
      transfer_stock_item: {
        Args: {
          p_item_id: string;
          p_new_order_customer_id?: string;
          p_note?: string;
          p_qty: number;
          p_target_order_id?: string;
        };
        Returns: string;
      };
      variant_ref_cost: { Args: { p_variant_id: string }; Returns: number };
      variant_ref_costs: {
        Args: { p_variant_ids: string[] };
        Returns: {
          ref_cost_currency: string | null;
          ref_cost_jpy: number;
          variant_id: string;
        }[];
      };
      vn_unaccent: { Args: { p_text: string }; Returns: string };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
