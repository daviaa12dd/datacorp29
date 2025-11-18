-- ============================================
-- MIGRATION: Adicionar colunas person_name e person_cpf
-- Data: 2025-11-17
-- Objetivo: Permitir exibição de nome e CPF formatado mesmo sem processos
-- ============================================

-- Adicionar coluna person_name se não existir
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'datacorp_checks' 
        AND column_name = 'person_name'
    ) THEN
        ALTER TABLE datacorp_checks 
        ADD COLUMN person_name TEXT;
        
        RAISE NOTICE 'Coluna person_name adicionada com sucesso!';
    ELSE
        RAISE NOTICE 'Coluna person_name já existe!';
    END IF;
END$$;

-- Adicionar coluna person_cpf se não existir
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'datacorp_checks' 
        AND column_name = 'person_cpf'
    ) THEN
        ALTER TABLE datacorp_checks 
        ADD COLUMN person_cpf TEXT;
        
        RAISE NOTICE 'Coluna person_cpf adicionada com sucesso!';
    ELSE
        RAISE NOTICE 'Coluna person_cpf já existe!';
    END IF;
END$$;

-- ============================================
-- VERIFICAÇÃO FINAL
-- ============================================
SELECT 
    table_name,
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_name = 'datacorp_checks'
AND column_name IN ('person_name', 'person_cpf')
ORDER BY column_name;
