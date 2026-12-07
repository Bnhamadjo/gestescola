type PaymentRequestError = {
  code?: string;
  message: string;
};

export function getPaymentErrorMessage(error: PaymentRequestError) {
  if (
    error.code === 'PGRST205'
    || error.code === '42P01'
    || /public\.school_payments.*schema cache|relation .*school_payments.* does not exist/i.test(error.message)
  ) {
    return 'A tabela de pagamentos não está disponível no Supabase. Aplique as migrations pendentes com `npx supabase db push` e atualize a página.';
  }
  return error.message;
}
