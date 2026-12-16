import React, { useState } from 'react';
import './EducationPage.css';

const courseTypes = ['Color', 'Cutting & styling', 'Extensions', 'Business', 'Client care'];

const courses = [
  {
    id: 'surfer-blonde-balayage',
    title: 'How to: Surfer Blonde Balayage',
    type: 'Color',
    educator: 'Sasso Education Preview',
    price: 29,
    duration: '42 min',
    level: 'Intermediate',
    description: 'Explore a sunlit, lived-in blonde placement with a consultation-first plan.',
    lessons: [
      { id: 'consultation', title: 'Consultation and inspiration mapping', duration: '8 min' },
      { id: 'sectioning', title: 'Sectioning for soft dimension', duration: '12 min' },
      { id: 'placement', title: 'Painting the balayage pattern', duration: '14 min' },
      { id: 'finish', title: 'Toning and finishing the look', duration: '8 min' },
    ],
  },
  {
    id: 'color-consultation',
    title: 'Color Consultation Foundations',
    type: 'Color',
    educator: 'Sasso Education Preview',
    price: 0,
    duration: '18 min',
    level: 'All levels',
    description: 'A practical framework for listening, setting expectations, and planning a color service.',
    lessons: [
      { id: 'listen', title: 'Ask better consultation questions', duration: '6 min' },
      { id: 'history', title: 'Understand hair history', duration: '7 min' },
      { id: 'plan', title: 'Share a clear service plan', duration: '5 min' },
    ],
  },
  {
    id: 'polished-blowout',
    title: 'A Polished, Long-Lasting Blowout',
    type: 'Cutting & styling',
    educator: 'Sasso Education Preview',
    price: 14,
    duration: '26 min',
    level: 'All levels',
    description: 'Build a smooth, touchable finish with a section-by-section styling routine.',
    lessons: [
      { id: 'prep', title: 'Prep and product placement', duration: '7 min' },
      { id: 'brush', title: 'Tension, brush, and airflow', duration: '11 min' },
      { id: 'finish', title: 'Set the shape and finish', duration: '8 min' },
    ],
  },
  {
    id: 'extension-consult',
    title: 'Extensions: The First Consultation',
    type: 'Extensions',
    educator: 'Sasso Education Preview',
    price: 0,
    duration: '15 min',
    level: 'All levels',
    description: 'Review lifestyle, maintenance, and goals before recommending an extension service.',
    lessons: [
      { id: 'goals', title: 'Set goals and expectations', duration: '5 min' },
      { id: 'care', title: 'Discuss care and maintenance', duration: '5 min' },
      { id: 'followup', title: 'Plan the next conversation', duration: '5 min' },
    ],
  },
  {
    id: 'rebooking',
    title: 'A Better Rebooking Conversation',
    type: 'Business',
    educator: 'Sasso Education Preview',
    price: 9,
    duration: '20 min',
    level: 'All levels',
    description: 'Help clients plan their next visit with a clear, low-pressure conversation.',
    lessons: [
      { id: 'timing', title: 'Connect timing to the service', duration: '7 min' },
      { id: 'options', title: 'Offer useful appointment options', duration: '7 min' },
      { id: 'followup', title: 'Make follow-up feel personal', duration: '6 min' },
    ],
  },
];

const formatPrice = (price) => (price === 0 ? 'Free' : `$${price.toFixed(2)}`);

function EducationPage({ library, setLibrary, onCourseActivity }) {
  const [activeTab, setActiveTab] = useState('marketplace');
  const [learningFilter, setLearningFilter] = useState('watched');
  const [priceFilter, setPriceFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [purchaseCourseId, setPurchaseCourseId] = useState('');

  const enrolledCourseIds = library.enrolledCourseIds || [];
  const purchasedCourseIds = library.purchasedCourseIds || [];
  const likedCourseIds = library.likedCourseIds || [];
  const savedForLaterIds = library.savedForLaterIds || [];
  const watchedLessonIds = library.watchedLessonIds || [];
  const hasAccess = (courseId) => (
    enrolledCourseIds.includes(courseId) || purchasedCourseIds.includes(courseId)
  );
  const courseWatchedLessonCount = (course) => course.lessons.filter(
    (lesson) => watchedLessonIds.includes(`${course.id}:${lesson.id}`)
  ).length;
  const toggleLibraryValue = (property, value) => {
    setLibrary((currentLibrary) => {
      const currentValues = currentLibrary[property] || [];
      return {
        ...currentLibrary,
        [property]: currentValues.includes(value)
          ? currentValues.filter((item) => item !== value)
          : [...currentValues, value],
      };
    });
  };
  const selectedCourse = courses.find((course) => course.id === selectedCourseId);
  const filteredCourses = courses.filter((course) => {
    const matchesPrice = priceFilter === 'all'
      || (priceFilter === 'free' && course.price === 0)
      || (priceFilter === 'paid' && course.price > 0);
    const matchesType = typeFilter === 'all' || course.type === typeFilter;
    return matchesPrice && matchesType;
  });
  const learningCourses = courses.filter((course) => {
    if (learningFilter === 'watched') {
      return courseWatchedLessonCount(course) > 0;
    }
    if (learningFilter === 'liked') {
      return likedCourseIds.includes(course.id);
    }
    if (learningFilter === 'saved') {
      return savedForLaterIds.includes(course.id);
    }
    return hasAccess(course.id);
  });

  const startFreeCourse = (course) => {
    setLibrary((currentLibrary) => ({
      ...currentLibrary,
      enrolledCourseIds: currentLibrary.enrolledCourseIds.includes(course.id)
        ? currentLibrary.enrolledCourseIds
        : [...currentLibrary.enrolledCourseIds, course.id],
    }));
    onCourseActivity(course, 'enroll');
    setSelectedCourseId(course.id);
  };

  const completePreviewPurchase = () => {
    const course = courses.find((item) => item.id === purchaseCourseId);
    if (!course || course.price <= 0) {
      return;
    }
    setLibrary((currentLibrary) => ({
      ...currentLibrary,
      enrolledCourseIds: currentLibrary.enrolledCourseIds.includes(course.id)
        ? currentLibrary.enrolledCourseIds
        : [...currentLibrary.enrolledCourseIds, course.id],
      purchasedCourseIds: currentLibrary.purchasedCourseIds.includes(course.id)
        ? currentLibrary.purchasedCourseIds
        : [...currentLibrary.purchasedCourseIds, course.id],
    }));
    onCourseActivity(course, 'purchase');
    setPurchaseCourseId('');
    setSelectedCourseId(course.id);
    setActiveTab('learning');
    setLearningFilter('access');
  };

  const toggleWatchedLesson = (course, lesson) => {
    toggleLibraryValue('watchedLessonIds', `${course.id}:${lesson.id}`);
  };

  const renderCourseCard = (course) => {
    const watchedCount = courseWatchedLessonCount(course);
    const accessAvailable = hasAccess(course.id);
    return (
      <article className="education-course-card" key={course.id}>
        <div className={`education-course-art type-${course.type.toLowerCase().replace(/[^a-z]+/g, '-')}`}>
          <span className="education-course-play" aria-hidden="true">▶</span>
          <span className="education-course-art-label">VIDEO CLASS · PREVIEW</span>
        </div>
        <div className="education-course-content">
          <div className="education-course-metadata">
            <span>{course.type}</span>
            <strong className={course.price === 0 ? 'is-free' : ''}>{formatPrice(course.price)}</strong>
          </div>
          <h3>{course.title}</h3>
          <p>{course.description}</p>
          <div className="education-course-facts">
            <span>{course.educator}</span>
            <span>{course.duration} · {course.level}</span>
            {watchedCount > 0 && (
              <span>{watchedCount}/{course.lessons.length} lessons watched</span>
            )}
          </div>
          <div className="education-course-actions">
            <button
              type="button"
              className="education-icon-button"
              onClick={() => toggleLibraryValue('likedCourseIds', course.id)}
              aria-pressed={likedCourseIds.includes(course.id)}
              aria-label={`${likedCourseIds.includes(course.id) ? 'Unlike' : 'Like'} ${course.title}`}
            >
              {likedCourseIds.includes(course.id) ? '♥ Liked' : '♡ Like'}
            </button>
            <button
              type="button"
              className="education-icon-button"
              onClick={() => toggleLibraryValue('savedForLaterIds', course.id)}
              aria-pressed={savedForLaterIds.includes(course.id)}
              aria-label={`${savedForLaterIds.includes(course.id) ? 'Remove from' : 'Save to'} My Learning: ${course.title}`}
            >
              {savedForLaterIds.includes(course.id) ? 'Saved' : 'Save for later'}
            </button>
            {accessAvailable ? (
              <button
                type="button"
                className="education-primary-button"
                onClick={() => setSelectedCourseId(course.id)}
              >
                Open class
              </button>
            ) : course.price === 0 ? (
              <button
                type="button"
                className="education-primary-button"
                onClick={() => startFreeCourse(course)}
              >
                Start free class
              </button>
            ) : (
              <button
                type="button"
                className="education-primary-button"
                onClick={() => setPurchaseCourseId(course.id)}
              >
                Buy · {formatPrice(course.price)}
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  if (selectedCourse) {
    const accessAvailable = hasAccess(selectedCourse.id);
    const watchedCount = courseWatchedLessonCount(selectedCourse);
    return (
      <div className="page-wrap education-page">
        <button
          type="button"
          className="education-back-button"
          onClick={() => setSelectedCourseId('')}
        >
          ← Back to {activeTab === 'marketplace' ? 'marketplace' : 'My learning'}
        </button>
        <header className="education-detail-heading">
          <div>
            <div className="eyebrow">{selectedCourse.type} · VIDEO CLASS</div>
            <h1>{selectedCourse.title}</h1>
            <p className="welcome-copy">
              {selectedCourse.description}
            </p>
          </div>
          <span className="education-price-tag">{formatPrice(selectedCourse.price)}</span>
        </header>
        <section className="education-video-placeholder">
          <div className="education-video-placeholder-mark" aria-hidden="true">▶</div>
          <div>
            <strong>{accessAvailable ? 'Class access preview' : 'Course preview'}</strong>
            <p>
              Video files are not included in this sample catalog yet. Lesson progress controls
              below let you preview the My Learning experience.
            </p>
          </div>
        </section>
        {!accessAvailable ? (
          <section className="education-locked-card">
            <div>
              <span className="eyebrow">PAID VIDEO CLASS</span>
              <h2>Unlock this class</h2>
              <p>
                Preview purchase only. No payment is collected; this will add the class to your
                learning library.
              </p>
            </div>
            <button
              type="button"
              className="education-primary-button"
              onClick={() => setPurchaseCourseId(selectedCourse.id)}
            >
              Buy · {formatPrice(selectedCourse.price)}
            </button>
          </section>
        ) : (
          <section className="education-lessons-section">
            <div className="education-section-heading">
              <div>
                <div className="eyebrow">YOUR PROGRESS</div>
                <h2>Course lessons</h2>
              </div>
              <span>{watchedCount}/{selectedCourse.lessons.length} watched</span>
            </div>
            <div className="education-lesson-list">
              {selectedCourse.lessons.map((lesson, index) => {
                const lessonKey = `${selectedCourse.id}:${lesson.id}`;
                const isWatched = watchedLessonIds.includes(lessonKey);
                return (
                  <article className="education-lesson-row" key={lesson.id}>
                    <span className="education-lesson-number">{String(index + 1).padStart(2, '0')}</span>
                    <div>
                      <strong>{lesson.title}</strong>
                      <span>{lesson.duration} · Video lesson preview</span>
                    </div>
                    <button
                      type="button"
                      className={isWatched ? 'is-watched' : ''}
                      onClick={() => toggleWatchedLesson(selectedCourse, lesson)}
                      aria-pressed={isWatched}
                    >
                      {isWatched ? 'Watched' : 'Mark watched'}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}
        {purchaseCourseId === selectedCourse.id && (
          <div className="education-dialog-backdrop">
            <section
              className="education-purchase-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="education-purchase-title"
            >
              <button
                type="button"
                className="education-dialog-close"
                onClick={() => setPurchaseCourseId('')}
                aria-label="Close preview purchase"
              >
                ×
              </button>
              <div className="eyebrow">PREVIEW PURCHASE · NO CHARGE</div>
              <h2 id="education-purchase-title">Unlock {selectedCourse.title}?</h2>
              <p>
                Listed price: {formatPrice(selectedCourse.price)}. This demo will not collect payment.
                It only adds the sample class to My Learning.
              </p>
              <div className="education-dialog-actions">
                <button
                  type="button"
                  className="education-secondary-button"
                  onClick={() => setPurchaseCourseId('')}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="education-primary-button"
                  onClick={completePreviewPurchase}
                >
                  Unlock preview
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page-wrap education-page">
      <header className="education-heading">
        <div>
          <div className="eyebrow">SASSO EDUCATION · VIDEO MARKETPLACE</div>
          <h1>Keep learning in your own time.</h1>
          <p className="welcome-copy">
            Discover practical classes from the beauty community, then return to your learning library.
          </p>
        </div>
        <span className="education-preview-label"><span /> SAMPLE CATALOG · PREVIEW</span>
      </header>

      <section className="education-preview-note">
        Sample class listings and prices are for product preview only. Preview purchases do not charge
        money, and no video files or external payment service are connected.
      </section>

      <nav className="education-tabs" aria-label="Education sections">
        <button
          type="button"
          className={activeTab === 'marketplace' ? 'is-active' : ''}
          onClick={() => setActiveTab('marketplace')}
          aria-current={activeTab === 'marketplace' ? 'page' : undefined}
        >
          Marketplace
        </button>
        <button
          type="button"
          className={activeTab === 'learning' ? 'is-active' : ''}
          onClick={() => setActiveTab('learning')}
          aria-current={activeTab === 'learning' ? 'page' : undefined}
        >
          My learning
        </button>
      </nav>

      {activeTab === 'marketplace' ? (
        <>
          <section className="education-marketplace-tools" aria-label="Filter classes">
            <div>
              <div className="eyebrow">VIDEO CLASSES</div>
              <h2>Find your next technique.</h2>
            </div>
            <div className="education-filters">
              <label>
                Price
                <select value={priceFilter} onChange={(event) => setPriceFilter(event.target.value)}>
                  <option value="all">Free and paid</option>
                  <option value="free">Free</option>
                  <option value="paid">Paid</option>
                </select>
              </label>
              <label>
                Type
                <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                  <option value="all">All types</option>
                  {courseTypes.map((type) => <option value={type} key={type}>{type}</option>)}
                </select>
              </label>
            </div>
          </section>
          <div className="education-course-grid">
            {filteredCourses.length ? filteredCourses.map(renderCourseCard) : (
              <p className="education-empty-state">No classes match these filters.</p>
            )}
          </div>
        </>
      ) : (
        <section className="education-learning-section">
          <div className="education-section-heading">
            <div>
              <div className="eyebrow">YOUR LIBRARY</div>
              <h2>My learning</h2>
            </div>
          </div>
          <div className="education-learning-filters" role="tablist" aria-label="My learning lists">
            {[
              ['watched', 'Watched'],
              ['liked', 'Liked'],
              ['saved', 'Saved for later'],
              ['access', 'My access'],
            ].map(([filter, label]) => (
              <button
                type="button"
                role="tab"
                aria-selected={learningFilter === filter}
                className={learningFilter === filter ? 'is-active' : ''}
                key={filter}
                onClick={() => setLearningFilter(filter)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="education-course-grid">
            {learningCourses.length ? learningCourses.map(renderCourseCard) : (
              <p className="education-empty-state">
                Nothing here yet. Browse the marketplace to start learning, like a class, or save it for later.
              </p>
            )}
          </div>
        </section>
      )}

      {purchaseCourseId && !selectedCourse && (
        <div className="education-dialog-backdrop">
          <section
            className="education-purchase-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="education-purchase-title"
          >
            <button
              type="button"
              className="education-dialog-close"
              onClick={() => setPurchaseCourseId('')}
              aria-label="Close preview purchase"
            >
              ×
            </button>
            <div className="eyebrow">PREVIEW PURCHASE · NO CHARGE</div>
            <h2 id="education-purchase-title">
              Unlock {courses.find((course) => course.id === purchaseCourseId).title}?
            </h2>
            <p>
              This demo will not collect payment. It only adds the sample class to My Learning.
            </p>
            <div className="education-dialog-actions">
              <button
                type="button"
                className="education-secondary-button"
                onClick={() => setPurchaseCourseId('')}
              >
                Cancel
              </button>
              <button
                type="button"
                className="education-primary-button"
                onClick={completePreviewPurchase}
              >
                Unlock preview
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default EducationPage;
