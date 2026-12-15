import {
  CreatePaymentRequest, CreatePaymentResult, PaymentProvider, RefundResult, SettlementRow, WebhookVerification,
} from '../domain/payment.provider';

/** Development and test gateway. Payments stay pending until completed through POST /payments/mock/{reference}/complete. */
export class MockProvider extends PaymentProvider {
  readonly name = 'mock';
  constructor(private readonly publicUrl: string) {
    super();
  }
  async createPayment(req: CreatePaymentRequest): Promise<CreatePaymentResult> {
    return { providerRef: `mock_${req.reference}`, checkoutUrl: `${this.publicUrl}/api/docs#/Payments/PaymentsController_mockComplete`, status: 'pending' };
  }
  verifyWebhook(): WebhookVerification {
    return { valid: false, reason: 'the mock provider has no webhooks' };
  }
  async getStatus() {
    return { status: 'pending' as const };
  }
  async refund(req: { reference: string }): Promise<RefundResult> {
    return { refundRef: `mock_refund_${req.reference}`, status: 'successful' };
  }
  async settlementReport(): Promise<SettlementRow[]> {
    return [];
  }
}
