jest.mock('../../src/modules/grievances/grievances.service', () => ({
  list: jest.fn(),
}));

const ExcelJS = require('exceljs');
const grievancesService = require('../../src/modules/grievances/grievances.service');
const { exportRegister } = require('../../src/modules/grievances/grievances.controller');

describe('grievance register export', () => {
  test('returns an Excel workbook with the public register fields', async () => {
    const submittedAt = new Date('2026-12-11T12:00:00.000Z');
    const deadline = new Date('2026-12-18T12:00:00.000Z');
    grievancesService.list.mockResolvedValue([{
      grievance_no: 'GRV-2026-0001',
      subject: 'Unpaid running bill',
      category: 'payment_delay',
      status: 'Under review',
      current_level: 1,
      company_name: 'Road Contractor',
      current_officer_name: 'Package Engineer',
      amount_involved: '250000',
      related_ref: 'BILL-17',
      submitted_at: submittedAt,
      original_deadline: deadline,
      current_deadline: deadline,
    }]);

    const res = {
      status: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
      send: jest.fn(),
    };
    const next = jest.fn();

    await exportRegister({ user: { role: 'contractor' } }, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      'attachment; filename="grievance-register.xlsx"'
    );

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.send.mock.calls[0][0]);
    const sheet = workbook.getWorksheet('Grievance register');
    expect(sheet.getCell('A1').value).toBe('Grievance number');
    expect(sheet.getCell('A2').value).toBe('GRV-2026-0001');
    expect(sheet.getCell('H2').value).toBe('250000');
    expect(sheet.getCell('J2').value).toEqual(submittedAt);
    expect(sheet.getCell('L2').value).toEqual(deadline);
  });
});
