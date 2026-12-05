import {
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from "@nestjs/common";
import { CatalogRepository } from "../repository/catalog.repository";
import { CatalogInputValidator } from "../validator/catalog.validator";
import { LecturerQuotaValidator } from "../validator/lecturer-quota.validator";
import { lecturerDto, pageDto } from "../mapper/catalog.mapper";
import {
  lecturerSchema,
  lecturerPatchSchema,
  type CatalogQuery,
} from "../dto/catalog.dto";
@Injectable()
export class LecturerService {
  constructor(private readonly repo: CatalogRepository) {}
  async findAll(q: CatalogQuery) {
    const [items, total] = await this.repo.lecturers(q);
    return pageDto(items.map(lecturerDto), total, q.page, q.pageSize);
  }
  async detail(id: string) {
    const item = await this.repo.lecturer(id);
    CatalogInputValidator.exists(item, "Không tìm thấy giảng viên");
    return lecturerDto(item);
  }
  async save(id: string | undefined, raw: unknown, actorId: string) {
    const input = id
      ? CatalogInputValidator.parse(lecturerPatchSchema, raw)
      : CatalogInputValidator.parse(lecturerSchema, raw);
    const old = id
      ? await this.repo.lecturer(id)
      : await this.repo.lecturerByCode(input.lecturerCode!);
    CatalogInputValidator.exists(
      old,
      "Giảng viên không tồn tại. Vui lòng liên hệ Admin tạo tài khoản giảng viên trước.",
    );
    const [department, title, areas, emailOwner] =
      await this.repo.lecturerReferences(input);
    if (input.departmentId)
      CatalogInputValidator.exists(department, "Bộ môn không tồn tại");
    if (input.titleId)
      CatalogInputValidator.exists(title, "Chức danh không tồn tại");
    if (input.researchAreaIds && areas.length !== input.researchAreaIds.length)
      throw new UnprocessableEntityException("Hướng chuyên môn không tồn tại");
    if (emailOwner && emailOwner.id !== old?.userId)
      throw new ConflictException("Email đã thuộc tài khoản khác");
    // UC05: chỉ khi giảm chỉ tiêu mới cần đối chiếu số sinh viên đang hướng dẫn.
    if (
      old &&
      input.maxStudents !== undefined &&
      input.maxStudents < old.maxStudents
    )
      LecturerQuotaValidator.assertNotBelowLoad(
        input.maxStudents,
        old.maxStudents,
        await this.repo.lecturerAdvisingLoad(old.id),
      );
    if (
      old &&
      input.isActive === false &&
      (await this.repo.lecturerAssignments(old.id))
    )
      throw new ConflictException(
        "GV đang có phân công; không được ngưng hoạt động trước khi xử lý phân công",
      );
    try {
      return lecturerDto(await this.repo.saveLecturer(old.id, input, actorId));
    } catch (error) {
      CatalogInputValidator.duplicate(error);
    }
  }
}
